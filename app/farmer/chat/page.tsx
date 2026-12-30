'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import {
  Send,
  User,
  CheckCircle2,
  ChevronLeft,
  Search,
  MessageSquare,
  Package,
  Phone,
  Clock,
  Sparkles,
} from 'lucide-react';
import { useTranslation } from '@/lib/locales/translate';

interface BuyerChatThread {
  id: string;
  name: string;
  avatar: string;
  phone: string;
  location: string;
  cropContext: string;
  unreadCount: number;
  lastMessageTime: string;
  lastMessageText: string;
  messages: {
    id: string;
    sender: 'buyer' | 'farmer';
    text: string;
    time: string;
  }[];
}

const INITIAL_THREADS: BuyerChatThread[] = [
  {
    id: 'thread-1',
    name: 'Aakash Verma',
    avatar: 'AV',
    phone: '+91 98450 12345',
    location: 'Bengaluru, Karnataka',
    cropContext: 'Fresh Hybrid Red Tomatoes (Order #SAM-6409)',
    unreadCount: 0,
    lastMessageTime: '02:35 PM',
    lastMessageText: 'Thank you! What is the estimated arrival time?',
    messages: [
      {
        id: '1',
        sender: 'buyer',
        text: 'Hello Ramesh ji! I placed an order for 5 kg Hybrid Tomatoes. Can you ensure they are harvested firm for salad use?',
        time: '02:22 PM',
      },
      {
        id: '2',
        sender: 'farmer',
        text: 'Namaste Aakash ji! Absolutely, we have specially hand-picked medium-firm vine tomatoes with high brix sweetness for your dispatch.',
        time: '02:30 PM',
      },
      {
        id: '3',
        sender: 'buyer',
        text: 'Thank you! What is the estimated arrival time?',
        time: '02:35 PM',
      },
    ],
  },
  {
    id: 'thread-2',
    name: 'Sneha Rao',
    avatar: 'SR',
    phone: '+91 98802 43642',
    location: 'Mysuru, Karnataka',
    cropContext: 'Nashik Premium Red Onions (Inquiry)',
    unreadCount: 1,
    lastMessageTime: '11:15 AM',
    lastMessageText: 'Do you offer bulk dispatch for 100 kg to Mysuru?',
    messages: [
      {
        id: '1',
        sender: 'buyer',
        text: 'Namaste! Do you offer bulk dispatch for 100 kg of Nashik Red Onions to Mysuru?',
        time: '11:15 AM',
      },
    ],
  },
  {
    id: 'thread-3',
    name: 'Yashwanth S',
    avatar: 'YS',
    phone: '+91 91482 54819',
    location: 'Mandya, Karnataka',
    cropContext: 'Ooty Sweet Red Carrots (Order #SAM-6880)',
    unreadCount: 0,
    lastMessageTime: 'Yesterday',
    lastMessageText: 'The carrots were delivered very fresh, thank you!',
    messages: [
      {
        id: '1',
        sender: 'buyer',
        text: 'The carrots were delivered very fresh, thank you!',
        time: 'Yesterday 04:10 PM',
      },
      {
        id: '2',
        sender: 'farmer',
        text: 'Glad to hear that Yashwanth ji! We appreciate your direct farm support.',
        time: 'Yesterday 04:30 PM',
      },
    ],
  },
];

export default function FarmerChatPage() {
  const [threads, setThreads] = useState<BuyerChatThread[]>(INITIAL_THREADS);
  const [activeThreadId, setActiveThreadId] = useState<string>('thread-1');
  const [replyText, setReplyText] = useState('');
  const [search, setSearch] = useState('');

  const activeThread = threads.find((t) => t.id === activeThreadId) || threads[0];

  const handleSelectThread = (threadId: string) => {
    setActiveThreadId(threadId);
    setThreads((prev) =>
      prev.map((t) => (t.id === threadId ? { ...t, unreadCount: 0 } : t))
    );
  };

  const handleSend = () => {
    if (!replyText.trim()) return;

    const newMsg = {
      id: String(Date.now()),
      sender: 'farmer' as const,
      text: replyText.trim(),
      time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };

    setThreads((prev) =>
      prev.map((t) => {
        if (t.id === activeThread.id) {
          return {
            ...t,
            lastMessageTime: newMsg.time,
            lastMessageText: newMsg.text,
            messages: [...t.messages, newMsg],
          };
        }
        return t;
      })
    );
    setReplyText('');
  };

  const filteredThreads = threads.filter(
    (t) =>
      t.name.toLowerCase().includes(search.toLowerCase()) ||
      t.cropContext.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="space-y-6 min-h-screen bg-gradient-to-br from-emerald-50/70 via-teal-50/30 to-amber-50/20 p-4 sm:p-6 lg:p-8 rounded-3xl border border-emerald-100/60 shadow-xs">
      {/* Top Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-emerald-200/60 bg-white/80 backdrop-blur-md p-5 rounded-2xl shadow-xs">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-xs font-mono font-bold text-emerald-900 bg-emerald-100 px-3 py-1 rounded-full flex items-center gap-1.5 border border-emerald-200">
              <MessageSquare className="w-3.5 h-3.5 text-emerald-600" />
              <span>Direct Buyer-to-Farmer Communications</span>
            </span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight mt-1">
            Buyer Chat & Inquiries
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            Discuss produce ripeness, custom harvesting requirements, order coordination, and deliveries.
          </p>
        </div>
      </div>

      {/* Main 2-Column Chat Layout */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 h-[720px] bg-white rounded-3xl border border-emerald-200/80 shadow-md overflow-hidden">
        {/* Left Column: Conversations List */}
        <div className="md:col-span-1 border-r border-slate-100 flex flex-col bg-slate-50/60">
          <div className="p-4 border-b border-slate-100 bg-white space-y-2">
            <h2 className="font-extrabold text-sm text-slate-900">Conversations</h2>
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search buyer or crop..."
                className="w-full pl-8 pr-3 py-1.5 rounded-xl bg-slate-50 border border-slate-200 text-xs focus:outline-none focus:border-emerald-600 font-medium"
              />
            </div>
          </div>

          <div className="flex-1 overflow-y-auto divide-y divide-slate-100">
            {filteredThreads.map((thread) => {
              const isActive = thread.id === activeThread.id;
              return (
                <button
                  key={thread.id}
                  onClick={() => handleSelectThread(thread.id)}
                  className={`w-full p-4 text-left flex items-start gap-3 transition-colors ${
                    isActive ? 'bg-emerald-50/80' : 'hover:bg-white'
                  }`}
                >
                  <div className="w-10 h-10 rounded-2xl bg-emerald-100 text-emerald-800 font-black text-xs flex items-center justify-center shrink-0">
                    {thread.avatar}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between">
                      <span className="font-extrabold text-xs text-slate-900 truncate">
                        {thread.name}
                      </span>
                      <span className="text-[10px] text-slate-400 font-mono">
                        {thread.lastMessageTime}
                      </span>
                    </div>
                    <span className="text-[10px] text-emerald-800 font-semibold block truncate">
                      {thread.cropContext}
                    </span>
                    <p className="text-[11px] text-slate-500 truncate mt-0.5">
                      {thread.lastMessageText}
                    </p>
                  </div>
                  {thread.unreadCount > 0 && (
                    <span className="w-5 h-5 rounded-full bg-emerald-600 text-white font-mono text-[10px] font-bold flex items-center justify-center shrink-0">
                      {thread.unreadCount}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Right Column: Active Conversation Pane */}
        <div className="md:col-span-2 flex flex-col bg-white">
          {/* Active Header */}
          <div className="p-4 border-b border-slate-100 flex items-center justify-between bg-slate-50/50">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-emerald-600 text-white font-black text-xs flex items-center justify-center">
                {activeThread.avatar}
              </div>
              <div>
                <div className="font-extrabold text-sm text-slate-900">{activeThread.name}</div>
                <div className="text-[11px] text-slate-500 font-mono flex items-center gap-2">
                  <span>{activeThread.location}</span>
                  <span>•</span>
                  <span className="text-emerald-700 font-bold">{activeThread.cropContext}</span>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <span className="text-[10px] font-mono font-bold bg-emerald-100 text-emerald-800 px-3 py-1 rounded-full">
                VERIFIED BUYER
              </span>
            </div>
          </div>

          {/* Messages Feed */}
          <div className="flex-1 overflow-y-auto p-5 space-y-3 bg-gradient-to-b from-white to-slate-50/30">
            {activeThread.messages.map((m) => {
              const isFarmer = m.sender === 'farmer';
              return (
                <div
                  key={m.id}
                  className={`flex flex-col ${isFarmer ? 'items-end' : 'items-start'}`}
                >
                  <div
                    className={`max-w-xs sm:max-w-md p-3.5 rounded-2xl text-xs leading-relaxed ${
                      isFarmer
                        ? 'bg-emerald-600 text-white rounded-br-xs shadow-xs'
                        : 'bg-slate-100 text-slate-800 rounded-bl-xs border border-slate-200/60'
                    }`}
                  >
                    {m.text}
                  </div>
                  <span className="text-[10px] font-mono text-slate-400 mt-1 px-1">
                    {m.time}
                  </span>
                </div>
              );
            })}
          </div>

          {/* Input Box */}
          <div className="p-4 border-t border-slate-100 bg-white flex items-center gap-2">
            <input
              type="text"
              value={replyText}
              onChange={(e) => setReplyText(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleSend()}
              placeholder={`Reply to ${activeThread.name}...`}
              className="flex-1 px-4 py-2.5 rounded-2xl bg-slate-50 border border-slate-200 text-xs focus:outline-none focus:border-emerald-600 focus:bg-white font-medium"
            />
            <button
              onClick={handleSend}
              className="p-2.5 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs transition-colors shrink-0"
              title="Send reply"
            >
              <Send className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
