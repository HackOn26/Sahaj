# TODO: Persistent Intent Chat Feature

## ✅ COMPLETED (6/6 Tasks - ALL DONE!)

1. ✅ **Source Tracking Schema** - ItemSource enum with 6 types
2. ✅ **Source Tagging** - All flows properly tag items
3. ✅ **Source Badges** - Color-coded UI badges with tooltips
4. ✅ **Smart Editing** - Source-aware item replacement
5. ✅ **Edge Cases** - Comprehensive handling with docs
6. ✅ **Intent Chat Widget** - Persistent chat in basket page

---

## ✨ Feature Complete!

### Task 3: Intent Chat Interface in Basket ✅

**Implemented:** Floating chat widget with Swiss International design style

**Features:**
- 🔴 Red square floating button (bottom-right)
- 💬 Clean chat interface with Swiss styling (black/white/red)
- ⚡ Real-time intent processing via `api.postIntent()`
- 🔄 Automatic basket refresh after updates
- 💫 Loading indicator with animated dots
- 📱 Mobile responsive (adapts to screen size)
- 🎯 Smart editing: preserves manual items, only updates intent items
- 🏷️ New items automatically get source badges

**Location:** Appears on basket page when items are present

**Files:**
- `src/components/BasketChatWidget.tsx` - Main widget component
- `src/components/DraftBasket.tsx` - Integration point

---

## What Was Built

This feature enables **source-aware cart management** with **persistent conversation**:

1. **Users can modify baskets naturally** via chat without leaving the page
2. **Every item knows its origin** (intent/browse/ghar/pantry/digest/manual)
3. **Smart editing preserves context** - only replaces items from the same source
4. **Visual badges** show where each item came from
5. **Edge cases handled** - duplicates, empty carts, source conflicts

---

## 🎉 All Tasks Complete!

---

## Implementation Details

### 1. Create Chat Widget Component

**File:** `src/components/BasketChatWidget.tsx`

```tsx
'use client';

import { useState } from 'react';
import { Send, MessageCircle, X } from 'lucide-react';
import { api } from '@/lib/client';

interface Message {
  from: 'user' | 'sahaj';
  text: string;
  timestamp: Date;
}

export function BasketChatWidget({ onBasketUpdate }: { onBasketUpdate: () => void }) {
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
        const sahajMsg: Message = {
          from: 'sahaj',
          text: `Updated basket with ${result.draft.lines.length} items`,
          timestamp: new Date()
        };
        setMessages(prev => [...prev, sahajMsg]);
        onBasketUpdate(); // Refresh parent component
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
      {/* Floating button */}
      {!isOpen && (
        <button
          onClick={() => setIsOpen(true)}
          className="fixed bottom-6 right-6 z-50 rounded-full p-4 shadow-lg transition-transform hover:scale-105"
          style={{ background: 'var(--brand)', color: '#0F1111' }}
          aria-label="Open chat"
        >
          <MessageCircle className="h-6 w-6" />
        </button>
      )}

      {/* Chat panel */}
      {isOpen && (
        <div className="fixed bottom-6 right-6 z-50 w-96 rounded-lg border border-border bg-card shadow-2xl">
          {/* Header */}
          <div 
            className="flex items-center justify-between rounded-t-lg px-4 py-3"
            style={{ background: 'var(--brand)', color: '#0F1111' }}
          >
            <div className="flex items-center gap-2">
              <MessageCircle className="h-5 w-5" />
              <span className="font-semibold">Quick Intent</span>
            </div>
            <button 
              onClick={() => setIsOpen(false)}
              className="rounded p-1 hover:bg-black/10"
              aria-label="Close chat"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* Messages */}
          <div className="flex h-96 flex-col gap-2 overflow-y-auto p-4">
            {messages.length === 0 && (
              <div className="text-center text-sm text-muted-foreground">
                Type a message to modify your basket
              </div>
            )}
            {messages.map((msg, idx) => (
              <div
                key={idx}
                className={`flex ${msg.from === 'user' ? 'justify-end' : 'justify-start'}`}
              >
                <div
                  className={`max-w-[80%] rounded-lg px-3 py-2 text-sm ${
                    msg.from === 'user'
                      ? 'bg-primary text-primary-foreground'
                      : 'border border-border bg-secondary'
                  }`}
                >
                  {msg.text}
                </div>
              </div>
            ))}
          </div>

          {/* Input */}
          <div className="border-t border-border p-3">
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
                className="flex-1 rounded-md border border-border bg-background px-3 py-2 text-sm"
              />
              <button
                onClick={sendMessage}
                disabled={busy || !input.trim()}
                className="rounded-md px-3 py-2 font-medium transition-colors disabled:opacity-50"
                style={{ background: 'var(--brand)', color: '#0F1111' }}
              >
                <Send className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
```

---

### 2. Integrate into DraftBasket

**File:** `src/components/DraftBasket.tsx`

**Add imports:**
```tsx
import { BasketChatWidget } from './BasketChatWidget';
```

**Add at end of component JSX (before closing div):**
```tsx
{/* Persistent intent chat widget */}
{hasLines && <BasketChatWidget onBasketUpdate={() => void load()} />}
```

---

### 3. Mobile Optimization

**Responsive behavior:**
- Desktop: Floating button bottom-right, 384px wide chat panel
- Mobile: Full-screen overlay when open
- Tablet: Adjust width to 90vw max

**CSS adjustments needed:**
```tsx
// In BasketChatWidget, update chat panel className:
className="fixed bottom-6 right-6 z-50 w-96 max-w-[calc(100vw-3rem)] rounded-lg border border-border bg-card shadow-2xl md:w-96"

// Messages container:
className="flex h-96 max-h-[60vh] flex-col gap-2 overflow-y-auto p-4"
```

---

### 4. Enhanced Features (Optional)

#### 4.1 Message History Persistence
Store messages in localStorage:
```tsx
useEffect(() => {
  const saved = localStorage.getItem('basket_chat_history');
  if (saved) setMessages(JSON.parse(saved));
}, []);

useEffect(() => {
  localStorage.setItem('basket_chat_history', JSON.stringify(messages));
}, [messages]);
```

#### 4.2 Clear Chat Button
Add to header:
```tsx
<button onClick={() => setMessages([])}>Clear</button>
```

#### 4.3 Typing Indicator
Show when processing:
```tsx
{busy && (
  <div className="flex justify-start">
    <div className="rounded-lg border border-border bg-secondary px-3 py-2">
      <div className="flex gap-1">
        <span className="animate-bounce">●</span>
        <span className="animate-bounce delay-100">●</span>
        <span className="animate-bounce delay-200">●</span>
      </div>
    </div>
  </div>
)}
```

#### 4.4 Quick Action Chips
Add below input:
```tsx
<div className="mt-2 flex flex-wrap gap-1">
  <button 
    onClick={() => setInput('add milk')}
    className="text-xs px-2 py-1 rounded-md border border-border"
  >
    + milk
  </button>
  <button 
    onClick={() => setInput('remove chips')}
    className="text-xs px-2 py-1 rounded-md border border-border"
  >
    - chips
  </button>
</div>
```

---

## Testing Checklist

- [ ] Chat widget opens/closes smoothly
- [ ] Messages appear in correct order
- [ ] Basket updates after intent sent
- [ ] Error messages display correctly
- [ ] Mobile responsive (full screen on small devices)
- [ ] Keyboard shortcuts work (Enter to send)
- [ ] Loading states show during API calls
- [ ] Multiple messages handle scrolling correctly
- [ ] Works alongside suggestions notifications
- [ ] Source badges appear on newly added items

---

## Time Estimate

- **Core Implementation:** 2-3 hours
- **Mobile Optimization:** 1 hour
- **Enhanced Features:** 2-3 hours
- **Testing & Polish:** 1 hour

**Total:** 6-8 hours for complete implementation

---

## Notes

- Smart editing already implemented - widget will preserve manual items
- Source tracking ready - new items will show correct badges
- API integration straightforward - uses existing `api.postIntent()`
- Consider adding to /recipes page as well for recipe modifications
