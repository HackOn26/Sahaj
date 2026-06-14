'use client';

import { useState } from 'react';
import { Send, MessageCircle, X } from 'lucide-react';
import { api } from '@/lib/client';

interface Message {
  from: 'user' | 'sahaj';
  text: string;
  timestamp: Date;
}

export function BasketChatWidget({ onBasketUpdate }: { onBasketUpdate: () => Promise<void> }) {
  const [isOpen, setIsOpen] = useState(false);
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);

  const sendMessage = async () => {
    if (!input.trim() || busy) return;
    
    const userMsg: Message = { from: 'user', text: input, timestamp: new Date() };
    setMessages(prev => [...prev, userMsg]);
    setInput('');
    setBusy(true);

    try {
      const result = await api.postIntent({ 
        text: input, 
        source: 'in_app_text' 
      });
      
      if (result.ok && result.draft) {
        // Wait for basket to refresh
        await onBasketUpdate();
        
        // Generate smart response based on mission context
        let responseText = '';
        const mission = result.draft.mission;
        
        if (mission?.occasion && mission.occasion !== 'routine') {
          // Show occasion-based response
          const occasions: Record<string, string> = {
            'movie_night': '🎬 Movie night',
            'dinner_party': '🍽️ Dinner party',
            'picnic': '🧺 Picnic',
            'festival': '🎉 Festival',
            'birthday_party': '🎂 Birthday party',
            'game_night': '🎮 Game night'
          };
          const occasionLabel = occasions[mission.occasion] || mission.occasion;
          responseText = `${occasionLabel} basket updated! ${result.draft.lines.length} items`;
        } else if (mission?.explicit_items && mission.explicit_items.length > 0) {
          // Show what items were requested
          const itemNames = mission.explicit_items.slice(0, 3).map(i => i.name).join(', ');
          const more = mission.explicit_items.length > 3 ? ` +${mission.explicit_items.length - 3} more` : '';
          responseText = `Added ${itemNames}${more}. Total: ${result.draft.lines.length} items`;
        } else {
          responseText = `Basket updated (${result.draft.lines.length} items)`;
        }
        
        const sahajMsg: Message = {
          from: 'sahaj',
          text: responseText,
          timestamp: new Date()
        };
        setMessages(prev => [...prev, sahajMsg]);
      } else if (result.parseFailed) {
        const errorMsg: Message = {
          from: 'sahaj',
          text: result.parseFailed.clarify || 'Could not understand that',
          timestamp: new Date()
        };
        setMessages(prev => [...prev, errorMsg]);
      }
    } catch (error) {
      const errorMsg: Message = {
        from: 'sahaj',
        text: 'Something went wrong. Please try again.',
        timestamp: new Date()
      };
      setMessages(prev => [...prev, errorMsg]);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      {/* Floating button - Swiss style */}
      {!isOpen && (
        <button
          onClick={() => setIsOpen(true)}
          className="fixed bottom-6 right-6 z-50 rounded-full p-4 text-white shadow-lg transition-all duration-150 hover:opacity-90"
          style={{ background: 'var(--brand)' }}
          aria-label="Open chat"
        >
          <MessageCircle className="h-6 w-6 text-white" strokeWidth={2} />
        </button>
      )}

      {/* Chat panel */}
      {isOpen && (
        <div className="fixed bottom-6 right-6 z-50 w-96 max-w-[calc(100vw-3rem)] overflow-hidden rounded-2xl border border-border bg-white shadow-xl md:w-96">
          {/* Header */}
          <div className="flex items-center justify-between px-4 py-3 text-white" style={{ background: 'var(--brand)' }}>
            <div className="flex items-center gap-2">
              <MessageCircle className="h-5 w-5 text-white" strokeWidth={2} />
              <span className="text-sm font-semibold text-white">Quick intent</span>
            </div>
            <button 
              onClick={() => setIsOpen(false)}
              className="p-1 transition-opacity hover:opacity-70"
              aria-label="Close chat"
            >
              <X className="h-4 w-4 text-white" strokeWidth={2.5} />
            </button>
          </div>

          {/* Messages */}
          <div className="flex h-96 max-h-[60vh] flex-col gap-3 overflow-y-auto p-4 bg-white">
            {messages.length === 0 && (
              <div className="text-center text-sm text-muted-foreground">
                Type a message to tweak your basket — e.g. &ldquo;add milk&rdquo; or &ldquo;remove chips&rdquo;.
              </div>
            )}
            {messages.map((msg, idx) => (
              <div
                key={idx}
                className={`flex ${msg.from === 'user' ? 'justify-end' : 'justify-start'}`}
              >
                <div
                  className={`max-w-[80%] rounded-2xl px-3.5 py-2 text-sm ${
                    msg.from === 'user'
                      ? 'bg-foreground text-background'
                      : 'border border-border bg-muted text-foreground'
                  }`}
                >
                  {msg.text}
                </div>
              </div>
            ))}
            {busy && (
              <div className="flex justify-start">
                <div className="rounded-2xl border border-border bg-muted px-4 py-3">
                  <div className="flex gap-1">
                    <span className="animate-bounce">●</span>
                    <span className="animate-bounce" style={{ animationDelay: '0.1s' }}>●</span>
                    <span className="animate-bounce" style={{ animationDelay: '0.2s' }}>●</span>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Input */}
          <div className="border-t border-border p-3 bg-white">
            <div className="flex gap-2">
              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !busy) sendMessage();
                }}
                placeholder="e.g., add milk, remove chips..."
                disabled={busy}
                className="flex-1 rounded-md border border-border bg-white px-3 py-2 text-sm outline-none transition-colors placeholder:text-muted-foreground focus-visible:border-[var(--brand)] disabled:opacity-40 disabled:bg-muted"
              />
              <button
                onClick={sendMessage}
                disabled={busy || !input.trim()}
                className="rounded-md px-4 py-2 text-white transition-opacity hover:opacity-90 disabled:opacity-40"
                style={{ background: 'var(--brand)' }}
              >
                <Send className="h-4 w-4" strokeWidth={2} />
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
