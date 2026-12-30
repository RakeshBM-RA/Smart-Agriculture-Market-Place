'use client';

import React, { useState, Suspense } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import {
  Send,
  Paperclip,
  CheckCircle2,
  Sprout,
  Image as ImageIcon,
  Clock,
  Sparkles,
  ChevronLeft,
} from 'lucide-react';
import { useMarketplace } from '@/lib/context/MarketplaceContext';
import { ChatMessage } from '@/lib/types/marketplace';

function BuyerChatContent() {
  const searchParams = useSearchParams();
  const farmerParam = searchParams.get('farmer') || 'Producer';
  const productParam = searchParams.get('product') || '';

  const { products, user } = useMarketplace();

  const referencedProduct = productParam
    ? products.find((p) => p.name.toLowerCase().includes(productParam.toLowerCase()))
    : products.find((p) => p.farmerName.toLowerCase() === farmerParam.toLowerCase());

  const QUICK_QUESTIONS = [
    'Is this 100% organic certified?',
    'When was this crop harvested?',
    'Can I place a bulk order?',
    'What is the estimated delivery time to my pincode?',
  ];

  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'msg-1',
      conversationId: 'conv-1',
      senderId: searchParams.get('farmerId') || 'farmer',
      senderRole: 'FARMER',
      senderName: farmerParam,
      text: `Namaste! How may I assist you with your harvest inquiry today?`,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      productRef: referencedProduct
        ? {
            id: referencedProduct.id,
            name: referencedProduct.name,
            price: referencedProduct.price,
            image: referencedProduct.images[0] || '',
            unit: referencedProduct.unit,
          }
        : undefined,
    },
  ]);

  const [inputText, setInputText] = useState('');

  const handleSendMessage = (textToSend?: string) => {
    const text = textToSend || inputText;
    if (!text.trim()) return;

    const userMsg: ChatMessage = {
      id: `msg-${Date.now()}`,
      conversationId: 'conv-1',
      senderId: user?.id || 'buyer',
      senderRole: 'BUYER',
      senderName: user?.name || 'Buyer',
      text,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };

    setMessages((prev) => [...prev, userMsg]);
    setInputText('');

    // Simulated quick farmer response
    setTimeout(() => {
      let replyText = 'Thank you for reaching out! ';
      if (text.includes('organic')) {
        replyText += 'Yes, all our harvests are certified organic by NPOP with zero synthetic sprays.';
      } else if (text.includes('harvested')) {
        replyText += 'Our team harvested this crop today morning at 06:00 AM for maximum sweetness and crispness.';
      } else if (text.includes('bulk')) {
        replyText += 'Absolutely! Bulk crates above 25 kg receive our special 12% farm-gate wholesale discount.';
      } else {
        replyText += 'We will hand-pack your batch with extra care in breathable eco-crates.';
      }

      const reply: ChatMessage = {
        id: `msg-${Date.now() + 1}`,
        conversationId: 'conv-1',
        senderId: 'farmer-ramesh-01',
        senderRole: 'FARMER',
        senderName: farmerParam,
        text: replyText,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      };
      setMessages((prev) => [...prev, reply]);
    }, 1200);
  };

  return (
    <div className="max-w-2xl mx-auto h-[82vh] flex flex-col bg-white rounded-3xl border border-slate-200 shadow-xl overflow-hidden animate-in fade-in">
      {/* Top Chat Header */}
      <div className="p-4 border-b border-slate-100 bg-slate-50/80 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Link href="/buyer" className="p-1 text-slate-400 hover:text-slate-700">
            <ChevronLeft className="w-5 h-5" />
          </Link>

          <div className="relative">
            <div className="w-10 h-10 rounded-2xl bg-emerald-100 border border-emerald-300 flex items-center justify-center font-bold text-emerald-800 text-xs">
              RP
            </div>
            <span className="absolute bottom-0 right-0 w-3 h-3 rounded-full bg-emerald-500 border-2 border-white" />
          </div>

          <div>
            <div className="flex items-center gap-1.5 font-extrabold text-sm text-slate-900">
              <span>{farmerParam}</span>
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
            </div>
            <div className="text-[11px] text-emerald-700 font-medium flex items-center gap-1">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
              <span>Online • Typical reply within 5 mins</span>
            </div>
          </div>
        </div>

        <div className="text-right">
          <span className="text-[10px] font-mono uppercase bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded font-bold">
            PRODUCER DIRECT
          </span>
        </div>
      </div>

      {/* Optional Product Reference Header Card */}
      {referencedProduct && (
        <div className="p-2.5 mx-4 mt-3 rounded-2xl bg-emerald-50/60 border border-emerald-200/80 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl overflow-hidden bg-white shrink-0 border border-emerald-200">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={referencedProduct.images[0]} alt="" className="w-full h-full object-cover" />
            </div>
            <div className="text-xs">
              <span className="text-slate-500 text-[10px]">Chatting about: </span>
              <span className="font-bold text-slate-900">{referencedProduct.name}</span>
              <span className="font-mono text-emerald-800 ml-2 font-bold">₹{referencedProduct.price}/{referencedProduct.unit}</span>
            </div>
          </div>

          <Link
            href={`/buyer/products/${referencedProduct.id}`}
            className="text-[11px] font-bold text-emerald-700 hover:underline px-2"
          >
            View Crop
          </Link>
        </div>
      )}

      {/* Message Stream */}
      <div className="flex-1 overflow-y-auto p-4 space-y-3">
        {messages.map((msg) => {
          const isMe = msg.senderRole === 'BUYER';

          return (
            <div
              key={msg.id}
              className={`flex flex-col ${isMe ? 'items-end' : 'items-start'}`}
            >
              <div
                className={`max-w-xs sm:max-w-md p-3.5 rounded-2xl text-xs leading-relaxed ${
                  isMe
                    ? 'bg-emerald-600 text-white rounded-br-xs shadow-xs'
                    : 'bg-slate-100 text-slate-800 rounded-bl-xs border border-slate-200/60'
                }`}
              >
                {msg.text}
              </div>
              <span className="text-[10px] text-slate-400 mt-1 font-mono px-1">
                {msg.timestamp}
              </span>
            </div>
          );
        })}
      </div>

      {/* Quick Question Chips */}
      <div className="p-2 px-4 border-t border-slate-100 bg-slate-50/50 flex items-center gap-2 overflow-x-auto text-[11px]">
        {QUICK_QUESTIONS.map((q) => (
          <button
            key={q}
            onClick={() => handleSendMessage(q)}
            className="px-3 py-1 rounded-full bg-white border border-slate-200 text-slate-700 hover:border-emerald-500 hover:text-emerald-800 transition-colors shrink-0 shadow-2xs font-medium"
          >
            {q}
          </button>
        ))}
      </div>

      {/* Input Row */}
      <div className="p-3 border-t border-slate-200 bg-white flex items-center gap-2">
        <button
          onClick={() => alert('Photo attachment simulated: Attach crop leaf or requirement image.')}
          className="p-2 text-slate-400 hover:text-slate-700 rounded-xl hover:bg-slate-100 transition-colors"
          title="Attach Image"
        >
          <ImageIcon className="w-5 h-5" />
        </button>

        <input
          type="text"
          value={inputText}
          onChange={(e) => setInputText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') handleSendMessage();
          }}
          placeholder="Type message to farmer..."
          className="flex-1 px-4 py-2.5 rounded-2xl bg-slate-50 border border-slate-200 text-xs focus:outline-none focus:border-emerald-600"
        />

        <button
          onClick={() => handleSendMessage()}
          className="p-2.5 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white shadow-md shadow-emerald-600/20 transition-colors"
          title="Send"
        >
          <Send className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}

export default function BuyerChatPage() {
  return (
    <Suspense
      fallback={
        <div className="max-w-2xl mx-auto h-[75vh] flex items-center justify-center">
          <div className="w-8 h-8 rounded-full border-2 border-emerald-600 border-t-transparent animate-spin" />
        </div>
      }
    >
      <BuyerChatContent />
    </Suspense>
  );
}
