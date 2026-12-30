'use client';

import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import {
  MarketplaceRole,
  UserProfile,
  StoredAccount,
  AccountSuggestion,
  MarketplaceProduct,
  CartItem,
  Order,
  OrderStatus,
  MarketNotification,
  IoTSensorNode,
  SmartIrrigationZone,
  IoTAlertItem,
  CropCalendarEntry,
  HarvestReminderEntry,
  DeliveryAddress,
} from '../types/marketplace';
import {
  DEFAULT_LOCALE,
  LOCALE_STORAGE_KEY,
  type Locale,
  isSupportedLocale,
} from '@/lib/config/locales';
import {
  INITIAL_IOT_NODES,
  INITIAL_IOT_ALERTS,
  CROP_CALENDAR_DATA,
} from '../data/marketplaceSeedData';

interface MarketplaceContextType {
  user: UserProfile | null;
  authLoaded: boolean;
  productsLoaded: boolean;
  role: MarketplaceRole;
  products: MarketplaceProduct[];
  cart: CartItem[];
  orders: Order[];
  wishlist: string[];
  notifications: MarketNotification[];
  iotNodes: IoTSensorNode[];
  iotAlerts: IoTAlertItem[];
  cropCalendar: CropCalendarEntry[];
  harvestReminders: HarvestReminderEntry[];
  irrigationZone: SmartIrrigationZone;
  savedAddresses: DeliveryAddress[];
  currentLocation: string;
  setCurrentLocation: (loc: string) => void;
  // Language
  language: Locale;
  setLanguage: (lang: Locale) => void;
  nlpResponseLanguage: Locale | null;
  setNlpResponseLanguage: (lang: Locale | null) => void;
  // Auth & Roles
  login: (emailOrPhone: string, password: string, roleChoice?: MarketplaceRole, rememberMe?: boolean) => Promise<UserProfile | null>;
  register: (userData: Partial<UserProfile> & { password: string }) => Promise<{ user: UserProfile | null; error?: string; code?: string }>;
  updateProfile: (updates: Partial<UserProfile> & { submitFarmerVerification?: boolean }) => Promise<UserProfile | null>;
  setRole: (role: MarketplaceRole) => Promise<boolean>;
  logout: () => Promise<void>;
  getRegisteredAccounts: () => StoredAccount[];
  getAccountSuggestions: () => AccountSuggestion[];
  restoreSession: () => Promise<UserProfile | null>;
  // Refresh DB data
  refreshProducts: () => Promise<void>;
  refreshOrders: () => Promise<void>;
  refreshAddresses: () => Promise<void>;
  addAddress: (addr: Omit<DeliveryAddress, 'id'>) => Promise<DeliveryAddress | null>;
  // Cart Actions
  addToCart: (product: MarketplaceProduct, quantity?: number) => void;
  updateCartQty: (productId: string, delta: number) => void;
  removeFromCart: (productId: string) => void;
  clearCart: () => void;
  cartTotal: number;
  cartItemsCount: number;
  // Wishlist
  toggleWishlist: (productId: string) => void;
  isWishlisted: (productId: string) => boolean;
  // Orders
  placeOrder: (details: {
    address: DeliveryAddress;
    methodId: 'standard' | 'express' | 'pickup';
    paymentMethod: any;
    discount?: number;
    orderId?: string;
    orderNumber?: string;
    transactionReference?: string;
    blockchainTxHash?: string;
    blockchainRecordHash?: string;
    blockNumber?: number;
    paymentStatus?: 'PENDING' | 'PENDING_COD' | 'PENDING_VERIFICATION' | 'PAID' | 'FAILED' | 'REFUNDED';
  }) => Order;
  updateOrderStatus: (orderId: string, status: OrderStatus) => void;
  // Farmer Operations
  addProduct: (product: Omit<MarketplaceProduct, 'id' | 'createdAt' | 'soldQty' | 'reservedQty' | 'reviewsCount'>) => void;
  updateProductStock: (productId: string, availableQty: number) => void;
  deleteProduct: (productId: string) => void;
  togglePump: () => void;
  addHarvestReminder: (rem: Omit<HarvestReminderEntry, 'id' | 'status'>) => void;
  // Notifications
  markNotificationAsRead: (id: string) => void;
  markAllNotificationsRead: () => void;
  deleteNotification: (id: string) => void;
  unreadNotificationsCount: number;
}

const MarketplaceContext = createContext<MarketplaceContextType | undefined>(undefined);

function deduplicateById<T extends { id: string }>(items: T[]): T[] {
  const map = new Map<string, T>();
  for (const item of items) {
    if (item && item.id != null) {
      map.set(String(item.id), item);
    }
  }
  return Array.from(map.values());
}

export function MarketplaceProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [authLoaded, setAuthLoaded] = useState(false);
  const [productsLoaded, setProductsLoaded] = useState(false);
  const [role, setRoleState] = useState<MarketplaceRole>('BUYER');
  const [products, setProducts] = useState<MarketplaceProduct[]>([]);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [wishlist, setWishlist] = useState<string[]>([]);
  const [notifications, setNotifications] = useState<MarketNotification[]>([]);
  const [iotNodes] = useState<IoTSensorNode[]>(INITIAL_IOT_NODES);
  const [iotAlerts] = useState<IoTAlertItem[]>(INITIAL_IOT_ALERTS);
  const [cropCalendar] = useState<CropCalendarEntry[]>(CROP_CALENDAR_DATA);
  const [harvestReminders, setHarvestReminders] = useState<HarvestReminderEntry[]>([]);
  const [savedAddresses, setSavedAddresses] = useState<DeliveryAddress[]>([]);
  const [currentLocation, setCurrentLocationState] = useState<string>('Bengaluru, Karnataka');

  const [language, setLanguageState] = useState<Locale>(DEFAULT_LOCALE);
  const [nlpResponseLanguage, setNlpResponseLanguageState] = useState<Locale | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    document.documentElement.lang = language;
  }, [language]);

  const [irrigationZone, setIrrigationZone] = useState<SmartIrrigationZone>({
    isAutoEnabled: true,
    isPumpRunning: false,
    currentSoilMoisture: 62,
    targetMoistureThreshold: 65,
    lastWateredTime: 'Not recorded',
    nextScheduledWatering: 'Auto schedule',
    waterSavedTodayLiters: 0,
  });

  const refreshProducts = useCallback(async (locationOverride?: string) => {
    try {
      const effectiveLoc = (locationOverride ?? currentLocation) || '';
      const prodRes = await fetch(
        `/api/farmer/products?limit=100&location=${encodeURIComponent(effectiveLoc)}`,
        { credentials: 'include', cache: 'no-store' }
      );
      if (prodRes.ok) {
        const prodData = await prodRes.json();
        const list = Array.isArray(prodData.data) ? prodData.data : Array.isArray(prodData.products) ? prodData.products : [];
        setProducts(deduplicateById(list));
      }
    } catch (err) {
      console.warn('Failed to fetch products from MySQL:', err);
    } finally {
      setProductsLoaded(true);
    }
  }, [currentLocation]);

  const setCurrentLocation = useCallback(
    (loc: string) => {
      const trimmed = String(loc || '').trim();
      if (!trimmed) return;
      setCurrentLocationState(trimmed);
      try {
        localStorage.setItem('sam_location', trimmed);
      } catch {}
      void refreshProducts(trimmed);
    },
    [refreshProducts]
  );

  const refreshAddresses = useCallback(async () => {
    try {
      const res = await fetch('/api/buyer/addresses', { credentials: 'include', cache: 'no-store' });
      if (res.ok) {
        const data = await res.json();
        if (data.authenticated && Array.isArray(data.addresses)) {
          setSavedAddresses(deduplicateById(data.addresses));
        } else {
          setSavedAddresses([]);
        }
      }
    } catch (err) {
      console.warn('Failed to load addresses:', err);
    }
  }, []);

  const refreshOrders = useCallback(async () => {
    try {
      const res = await fetch('/api/buyer/orders', { credentials: 'include', cache: 'no-store' });
      if (res.ok) {
        const data = await res.json();
        if (data.authenticated && Array.isArray(data.orders)) {
          setOrders(deduplicateById(data.orders));
        } else {
          setOrders([]);
        }
      }
    } catch (err) {
      console.warn('Failed to load buyer orders:', err);
    }
  }, []);

  const syncAuthenticatedUserState = useCallback(
    async (activeUser: UserProfile | null) => {
      if (!activeUser) {
        setOrders([]);
        setSavedAddresses([]);
        setWishlist([]);
        setNotifications([]);
        return;
      }

      setLanguageState(DEFAULT_LOCALE);
      try {
        localStorage.setItem(LOCALE_STORAGE_KEY, DEFAULT_LOCALE);
      } catch {}

      if (activeUser.villageOrCity || activeUser.state) {
        const loc = [activeUser.villageOrCity || activeUser.district, activeUser.state]
          .filter(Boolean)
          .join(', ');
        if (loc) setCurrentLocationState(loc);
      }

      // Load authenticated buyer cart, wishlist, addresses, orders, notifications from MySQL
      await Promise.all([
        fetch('/api/buyer/cart', { credentials: 'include', cache: 'no-store' })
          .then((r) => (r.ok ? r.json() : null))
          .then((d) => {
            if (d?.authenticated && Array.isArray(d.items)) {
              setCart(d.items);
            }
          })
          .catch(() => {}),
        fetch('/api/buyer/wishlist', { credentials: 'include', cache: 'no-store' })
          .then((r) => (r.ok ? r.json() : null))
          .then((d) => {
            if (d?.authenticated && Array.isArray(d.productIds)) {
              setWishlist(Array.from(new Set(d.productIds)));
            }
          })
          .catch(() => {}),
        refreshAddresses(),
        refreshOrders(),
        fetch('/api/notifications', { credentials: 'include', cache: 'no-store' })
          .then((r) => (r.ok ? r.json() : null))
          .then((d) => {
            if (d?.authenticated && Array.isArray(d.notifications)) {
              setNotifications(deduplicateById(d.notifications));
            }
          })
          .catch(() => {}),
        fetch('/api/farmer/reminders', { credentials: 'include', cache: 'no-store' })
          .then((r) => (r.ok ? r.json() : null))
          .then((d) => {
            if (Array.isArray(d?.data)) {
              setHarvestReminders(d.data);
            }
          })
          .catch(() => {}),
      ]);
    },
    [refreshAddresses, refreshOrders]
  );

  // Initial mount: restore locale, clean guest cart, load live MySQL products & session
  useEffect(() => {
    if (typeof window === 'undefined') return;

    try {
      setLanguageState(DEFAULT_LOCALE);
      localStorage.setItem(LOCALE_STORAGE_KEY, DEFAULT_LOCALE);
      localStorage.removeItem('sam_nlp_response_language');
      const savedLoc = localStorage.getItem('sam_location');
      if (savedLoc) {
        setCurrentLocationState(savedLoc);
      }

      // Only preserve temporary guest cart before checking server session
      const savedGuestCart = localStorage.getItem('sam_guest_cart');
      if (savedGuestCart) {
        const parsed = JSON.parse(savedGuestCart);
        if (Array.isArray(parsed)) setCart(parsed);
      }

      // Purge legacy fake cached keys so stale seed data never resurfaces
      localStorage.removeItem('sam_products');
      localStorage.removeItem('sam_orders');
      localStorage.removeItem('sam_wishlist');
      localStorage.removeItem('sam_session_token');
      localStorage.removeItem('sam_role');
    } catch {
      // ignore storage errors
    }

    async function init() {
      await refreshProducts();
      try {
         const res = await fetch('/api/auth/session', {
           credentials: 'include',
           cache: 'no-store',
         });
        if (res.ok) {
          const data = (await res.json()) as { user?: UserProfile | null };
          const sessionUser = data.user || null;
          setUser(sessionUser);
          if (sessionUser?.role) {
            setRoleState(sessionUser.role);
          }
          await syncAuthenticatedUserState(sessionUser);
        }
      } catch (err) {
        console.warn('Could not restore session:', err);
      } finally {
        setAuthLoaded(true);
      }
    }

    init();
  }, [refreshProducts, syncAuthenticatedUserState]);

  const setRole = async (newRole: MarketplaceRole): Promise<boolean> => {
    if (!user || newRole === 'ADMIN') return false;

    try {
      const res = await fetch('/api/auth/role', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ role: newRole }),
      });
      if (!res.ok) return false;

      const data = await res.json().catch(() => ({}));
      const verifiedUser = data.user || { ...user, role: newRole };
      setUser(verifiedUser);
      setRoleState(verifiedUser.role || newRole);
      return true;
    } catch {
      return false;
    }
  };

  const setLanguage = (_lang: Locale) => {
    setLanguageState(DEFAULT_LOCALE);
    try {
      localStorage.setItem(LOCALE_STORAGE_KEY, DEFAULT_LOCALE);
    } catch {}
    if (user) {
      fetch('/api/auth/profile', {
        method: 'PATCH',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ preferredLanguage: DEFAULT_LOCALE }),
      }).catch(() => {});
    }
  };

  const setNlpResponseLanguage = (lang: Locale | null) => {
    setNlpResponseLanguageState(lang);
  };

  const login = async (
    emailOrPhone: string,
    password: string,
    roleChoice?: MarketplaceRole,
    rememberMe = true
  ): Promise<UserProfile | null> => {
    try {
    const res = await fetch('/api/auth/login', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identifier: emailOrPhone, password, roleChoice, rememberMe }),
    });
      if (!res.ok) return null;
      const data = await res.json();
       if (!data.success || !data.user) return null;

       const sessionRes = await fetch('/api/auth/session', {
         credentials: 'include',
         cache: 'no-store',
       });
       if (!sessionRes.ok) return null;
       const sessionData = await sessionRes.json().catch(() => ({}));
       if (!sessionData.user) return null;

       setUser(sessionData.user);
       setRoleState(sessionData.user.role || 'BUYER');
      await syncAuthenticatedUserState(sessionData.user);
      return sessionData.user;
    } catch (e) {
      console.warn('Login failed', e);
      return null;
    }
  };

  const register = async (
    userData: Partial<UserProfile> & { password: string }
  ): Promise<{ user: UserProfile | null; error?: string; code?: string }> => {
    try {
    const res = await fetch('/api/auth/register', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(userData),
    });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success || !data.user) {
        return {
          user: null,
          error: data.error || 'Unexpected registration failure.',
          code: data.code || 'UNEXPECTED_ERROR',
        };
      }

      const sessionRes = await fetch('/api/auth/session', {
        credentials: 'include',
        cache: 'no-store',
      });
      const sessionData = sessionRes.ok ? await sessionRes.json().catch(() => ({})) : {};
      if (!sessionData.user) {
        return {
          user: null,
          error: 'Account created, but the authenticated session could not be verified. Please sign in.',
          code: 'SESSION_VERIFICATION_FAILED',
        };
      }

      setUser(sessionData.user);
      setRoleState(sessionData.user.role || 'BUYER');
      await syncAuthenticatedUserState(sessionData.user);
      return { user: sessionData.user };
    } catch (e: any) {
      console.warn('Registration failed', e);
      return {
        user: null,
        error: e?.message || 'Unexpected registration failure.',
        code: 'NETWORK_ERROR',
      };
    }
  };

  const updateProfile = async (
    updates: Partial<UserProfile> & { submitFarmerVerification?: boolean }
  ): Promise<UserProfile | null> => {
    try {
      const res = await fetch('/api/auth/profile', {
        method: 'PATCH',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(updates),
      });
      if (!res.ok) return null;
      const data = await res.json();
      if (!data.success || !data.user) return null;

      setUser(data.user);
      if (data.user.role) setRoleState(data.user.role);
      await refreshProducts();
      return data.user;
    } catch (err) {
      console.warn('Profile update failed:', err);
      return null;
    }
  };

  const getRegisteredAccounts = (): StoredAccount[] => [];
  const getAccountSuggestions = (): AccountSuggestion[] => [];

  const restoreSession = useCallback(async (): Promise<UserProfile | null> => {
    try {
      const response = await fetch('/api/auth/session', {
        credentials: 'include',
        cache: 'no-store',
      });
      if (!response.ok) {
        setUser(null);
        setRoleState('BUYER');
        return null;
      }
      const data = (await response.json()) as { user?: UserProfile | null };
      if (!data.user) {
        setUser(null);
        setRoleState('BUYER');
        return null;
      }

      setUser(data.user);
      setRoleState(data.user.role || 'BUYER');
      await syncAuthenticatedUserState(data.user);
      return data.user;
    } catch (e) {
      console.warn('Session restore failed', e);
      return null;
    }
  }, [syncAuthenticatedUserState]);

  const logout = async () => {
    try {
      await fetch('/api/auth/logout', { method: 'POST', credentials: 'include' });
    } catch {}
    setUser(null);
    setOrders([]);
    setSavedAddresses([]);
    setWishlist([]);
    setNotifications([]);
    setCart([]);
    setRoleState('BUYER');
    try {
      localStorage.removeItem('sam_session_token');
      localStorage.removeItem('sam_role');
    } catch {}
  };

  const addAddress = async (addr: Omit<DeliveryAddress, 'id'>): Promise<DeliveryAddress | null> => {
    if (!user) return null;
    try {
      const res = await fetch('/api/buyer/addresses', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(addr),
      });
      if (!res.ok) return null;
      const data = await res.json();
      if (data.success && data.address) {
        setSavedAddresses((prev) => deduplicateById([data.address, ...prev]));
        return data.address;
      }
      return null;
    } catch {
      return null;
    }
  };

  const persistGuestCart = (items: CartItem[]) => {
    try {
      localStorage.setItem('sam_guest_cart', JSON.stringify(items));
    } catch {}
  };

  const addToCart = (product: MarketplaceProduct, quantity = 1) => {
    if (!product || product.isAvailable === false || product.availableQty <= 0) {
      return;
    }

    const existingIndex = cart.findIndex((item) => item.productId === product.id);
    let newCart: CartItem[];
    if (existingIndex > -1) {
      newCart = cart.map((item, idx) =>
        idx === existingIndex
          ? { ...item, quantity: Math.min(product.availableQty, item.quantity + quantity) }
          : item
      );
    } else {
      newCart = [
        ...cart,
        {
          id: `cart-${product.id}`,
          productId: product.id,
          product,
          quantity: Math.min(product.availableQty, Math.max(1, quantity)),
          addedAt: new Date().toISOString(),
        },
      ];
    }
    setCart(newCart);
    if (user) {
      fetch('/api/buyer/cart', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ productId: Number(product.id), quantity, mode: 'increment' }),
      }).catch(() => {});
    } else {
      persistGuestCart(newCart);
    }
  };

  const updateCartQty = (productId: string, delta: number) => {
    let nextQty = 0;
    const newCart = cart
      .map((item) => {
        if (item.productId === productId) {
          const maxAvail = item.product.availableQty > 0 ? item.product.availableQty : 9999;
          nextQty = Math.min(maxAvail, item.quantity + delta);
          return nextQty > 0 ? { ...item, quantity: nextQty } : null;
        }
        return item;
      })
      .filter(Boolean) as CartItem[];
    setCart(newCart);

    if (user) {
      if (nextQty <= 0) {
        fetch(`/api/buyer/cart?productId=${encodeURIComponent(productId)}`, { method: 'DELETE' }).catch(() => {});
      } else {
        fetch('/api/buyer/cart', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ productId: Number(productId), quantity: nextQty, mode: 'set' }),
        }).catch(() => {});
      }
    } else {
      persistGuestCart(newCart);
    }
  };

  const removeFromCart = (productId: string) => {
    const newCart = cart.filter((item) => item.productId !== productId);
    setCart(newCart);
    if (user) {
      fetch(`/api/buyer/cart?productId=${encodeURIComponent(productId)}`, { method: 'DELETE' }).catch(() => {});
    } else {
      persistGuestCart(newCart);
    }
  };

  const clearCart = () => {
    setCart([]);
    if (user) {
      fetch('/api/buyer/cart?clearAll=true', { method: 'DELETE' }).catch(() => {});
    }
    persistGuestCart([]);
  };

  const toggleWishlist = (productId: string) => {
    const exists = wishlist.includes(productId);
    const next = exists ? wishlist.filter((id) => id !== productId) : [...wishlist, productId];
    setWishlist(next);
    if (user) {
      fetch('/api/buyer/wishlist', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ productId: Number(productId) }),
      }).catch(() => {});
    }
  };

  const isWishlisted = (productId: string) => wishlist.includes(productId);

  const cartTotal = cart.reduce((sum, item) => sum + item.product.price * item.quantity, 0);
  const cartItemsCount = cart.reduce((sum, item) => sum + item.quantity, 0);

  const placeOrder = ({
    address,
    methodId,
    paymentMethod,
    discount = 0,
    orderId,
    orderNumber,
    transactionReference,
    blockchainTxHash,
    blockchainRecordHash,
    blockNumber,
    paymentStatus = 'PAID',
  }: {
    address: DeliveryAddress;
    methodId: 'standard' | 'express' | 'pickup';
    paymentMethod: any;
    discount?: number;
    orderId?: string;
    orderNumber?: string;
    transactionReference?: string;
    blockchainTxHash?: string;
    blockchainRecordHash?: string;
    blockNumber?: number;
    paymentStatus?: 'PENDING' | 'PENDING_COD' | 'PENDING_VERIFICATION' | 'PAID' | 'FAILED' | 'REFUNDED';
  }): Order => {
    const fee = methodId === 'express' ? 80 : methodId === 'pickup' ? 0 : cartTotal > 500 ? 0 : 40;
    const subtotal = cartTotal;
    const total = Math.max(0, subtotal + fee - discount);
    const orderNum = orderNumber || `SAM-2026-${Date.now().toString().slice(-6)}`;

    const newOrder: Order = {
      id: orderId || `ord-${Date.now()}`,
      orderNumber: orderNum,
      invoiceNumber: `INV-2026-${Date.now().toString().slice(-5)}`,
      createdAt: new Date().toISOString(),
      buyerId: user?.id || '',
      buyerName: address.fullName,
      buyerPhone: address.phone,
      deliveryAddress: address,
      transactionReference,
      blockchainTxHash,
      blockchainRecordHash,
      blockNumber,
      deliveryMethod: {
        id: methodId,
        title:
          methodId === 'express'
            ? 'Express Next-Day Delivery'
            : methodId === 'pickup'
            ? 'Direct Farm Gate Pickup'
            : 'Standard AgriExpress Delivery',
        description: 'Direct farm dispatch',
        fee,
        estimateDays: methodId === 'express' ? 'Next Day' : '2-3 Business Days',
      },
      items: cart.map((item) => ({
        productId: item.productId,
        productName: item.product.name,
        productImage: item.product.images[0] || '',
        unit: item.product.unit,
        unitPrice: item.product.price,
        quantity: item.quantity,
        totalPrice: item.product.price * item.quantity,
        farmerId: item.product.farmerId,
        farmerName: item.product.farmerName,
      })),
      subtotal,
      deliveryFee: fee,
      discount,
      tax: 0,
      totalAmount: total,
      paymentMethod,
      paymentStatus,
      orderStatus: paymentMethod === 'COD' ? 'ORDER_CONFIRMED' : 'ORDER_PLACED',
      courierPartner: 'AgroLogistics Direct',
      trackingSteps: [
        {
          title: 'Order Placed',
          description: 'Recorded in AgriSmart database & blockchain ledger',
          timestamp: new Date().toISOString(),
          isCompleted: true,
          isCurrent: true,
        },
        {
          title: 'Order Confirmed',
          description: 'Awaiting farmer dispatch',
          timestamp: '',
          isCompleted: paymentMethod === 'COD',
          isCurrent: false,
        },
        {
          title: 'Shipped',
          description: 'Dispatched from farm gate',
          timestamp: '',
          isCompleted: false,
          isCurrent: false,
        },
        {
          title: 'Delivered',
          description: 'Delivered to buyer',
          timestamp: '',
          isCompleted: false,
          isCurrent: false,
        },
      ],
    };

    setOrders((prev) => deduplicateById([newOrder, ...prev]));
    clearCart();
    // Refresh live products & orders from MySQL so stock reflects atomic DB deduction
    refreshProducts();
    if (user) refreshOrders();

    return newOrder;
  };

  const updateOrderStatus = (orderId: string, status: OrderStatus) => {
    setOrders((prev) =>
      prev.map((ord) => (ord.id === orderId ? { ...ord, orderStatus: status } : ord))
    );
    fetch('/api/farmer/orders', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: orderId, status }),
    })
      .then(() => {
        refreshProducts();
        refreshOrders();
      })
      .catch((err) => console.warn('Could not sync status with MySQL', err));
  };

  const addProduct = (
    item: Omit<MarketplaceProduct, 'id' | 'createdAt' | 'soldQty' | 'reservedQty' | 'reviewsCount'>
  ) => {
    // Refresh from MySQL directly after POST /api/farmer/products to avoid client/DB ID mismatch duplicates
    refreshProducts();
    const newNotif: MarketNotification = {
      id: `notif-local-${Date.now()}`,
      category: 'Market',
      title: `Product Listed: ${item.name}`,
      message: `Listed ${item.availableQty} ${item.unit} at ₹${item.price}/${item.unit}.`,
      timestamp: new Date().toISOString(),
      isRead: false,
      linkUrl: '/farmer/products',
    };
    setNotifications((prev) => deduplicateById([newNotif, ...prev]));
  };

  const updateProductStock = (productId: string, availableQty: number) => {
    setProducts((prev) =>
      prev.map((p) => {
        if (p.id === productId) {
          return {
            ...p,
            availableQty,
            isAvailable: availableQty > 0,
            status: availableQty <= 0 ? 'OUT_OF_STOCK' : availableQty < 50 ? 'LOW_STOCK' : 'IN_STOCK',
          };
        }
        return p;
      })
    );
  };

  const deleteProduct = (productId: string) => {
    setProducts((prev) => prev.filter((p) => p.id !== productId));
  };

  const togglePump = () => {
    setIrrigationZone((prev) => {
      const nextRunning = !prev.isPumpRunning;
      return {
        ...prev,
        isPumpRunning: nextRunning,
        lastWateredTime: nextRunning ? 'Running now...' : new Date().toLocaleTimeString(),
      };
    });
  };

  const addHarvestReminder = (rem: Omit<HarvestReminderEntry, 'id' | 'status'>) => {
    const newReminder: HarvestReminderEntry = {
      ...rem,
      id: `rem-${Date.now()}`,
      status: 'PENDING',
    };
    setHarvestReminders((prev) => deduplicateById([newReminder, ...prev]));
  };

  const markNotificationAsRead = (id: string) => {
    setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, isRead: true } : n)));
    if (user && /^\d+$/.test(id)) {
      fetch('/api/notifications', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: Number(id) }),
      }).catch(() => {});
    }
  };

  const markAllNotificationsRead = () => {
    setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
    if (user) {
      fetch('/api/notifications', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ markAll: true }),
      }).catch(() => {});
    }
  };

  const deleteNotification = (id: string) => {
    setNotifications((prev) => prev.filter((n) => n.id !== id));
    if (user && /^\d+$/.test(id)) {
      fetch(`/api/notifications?id=${encodeURIComponent(id)}`, { method: 'DELETE' }).catch(() => {});
    }
  };

  const unreadNotificationsCount = notifications.filter((n) => !n.isRead).length;

  return (
    <MarketplaceContext.Provider
      value={{
        user,
        authLoaded,
        productsLoaded,
        role,
        products,
        cart,
        orders,
        wishlist,
        notifications,
        iotNodes,
        iotAlerts,
        cropCalendar,
        harvestReminders,
        irrigationZone,
        savedAddresses,
        currentLocation,
        setCurrentLocation,
        language,
        setLanguage,
        nlpResponseLanguage,
        setNlpResponseLanguage,
        login,
        register,
        updateProfile,
        setRole,
        logout,
        getRegisteredAccounts,
        getAccountSuggestions,
        restoreSession,
        refreshProducts,
        refreshOrders,
        refreshAddresses,
        addAddress,
        addToCart,
        updateCartQty,
        removeFromCart,
        clearCart,
        cartTotal,
        cartItemsCount,
        toggleWishlist,
        isWishlisted,
        placeOrder,
        updateOrderStatus,
        addProduct,
        updateProductStock,
        deleteProduct,
        togglePump,
        addHarvestReminder,
        markNotificationAsRead,
        markAllNotificationsRead,
        deleteNotification,
        unreadNotificationsCount,
      }}
    >
      {children}
    </MarketplaceContext.Provider>
  );
}

export function useMarketplace() {
  const context = useContext(MarketplaceContext);
  if (!context) {
    throw new Error('useMarketplace must be used within a MarketplaceProvider');
  }
  return context;
}
