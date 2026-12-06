# Ghewar

![npm](https://img.shields.io/npm/v/ghewar)


## Table of Contents

- [Introduction](#introduction)
- [Installation](#installation)
- [Usage](#usage)
- [Components](#components)
- [Contributing](#contributing)
- [License](#license)

## Introduction

Welcome to **Ghewar**! This library provides a collection of reusable React components designed to help you build your applications quickly and efficiently. Each component is customizable and adheres to best practices.

## Installation

You can install the library via npm:

```bash
npm install ghewar
```

## Usage

### Simple Card 
```bash
import { Button, Card, Heading } from 'ghewar'

const App = () => (
  <div>
    <Card 
        variant='secondary'
        size='medium'
        header = {<Heading level={2}>This is a sample card</Heading>}
        body = {<p>This is a sample card body text</p>}
        footer = {<Button onClick={()=>alert('Clicked OK')}>OK</Button>}
      />
  </div>
);

export default App;
```

### Complex Card 
```bash
import { Button, Card, Heading, ImageContainer, Stack } from "ghewar";
import { Product } from "./ListingPage";

const ProductCard = ({ title, price, thumbnail }: Product) => {
  return (
    <Card
      header={
        <Heading level={5} textStyle="bold">
          {title}
        </Heading>
      }
      body={
        <Stack direction="horizontal" justifyContent="space-between">
          <p>{price}</p>
          <ImageContainer src={thumbnail} alt={title} />
        </Stack>
      }
      footer={<Button onClick={() => alert("Product is added..")}>ADD</Button>}
      variant="default"
      size="medium"
    />
  );
};

export default ProductCard;
```

### Fetching data from Service 
```bash
import { DotLoader, ErrorDisplay, Stack, useFetch } from "ghewar";
import ProductCard from "./ProductCard";

export interface Product {
  id?: number;
  title: string;
  price: string;
  thumbnail: string;
}

const ListingPage = () => {
  const { data, isLoading, error } = useFetch<Product>({
    url: "https://dummyjson.com",
    endpoint: "products",
    dataKey: "products",
  });

  if (isLoading) return <DotLoader />;
  if (error) return <ErrorDisplay />;
  if (!data || data.length < 1) {
    return <p>There is no data to display..</p>;
  }

  return (
    <Stack direction="horizontal">
      {data.map((dataItem) => (
        <div key={dataItem.id}>
          <ProductCard
            title={dataItem.title}
            price={dataItem.price}
            thumbnail={dataItem.thumbnail}
          />
        </div>
      ))}
    </Stack>
  );
};

export default ListingPage;
```

### Chat with streaming responses (SSE)

The chat is split into two layers:

- **`<Chat />`** is UI only. It renders whatever a `chat` controller gives it and never calls the network itself.
- **Hooks** own the conversation state and the connection. `useSSEChat` streams over Server-Sent Events, and
  `useChat` works with any transport you write (WebSocket, an SDK, a mock for tests).

```bash
import { Chat, useSSEChat } from "ghewar";

const SupportChat = () => {
  const chat = useSSEChat({
    endpoint: "https://api.example.com/chat",
    headers: async () => ({ Authorization: `Bearer ${await getToken()}` }),
    buildBody: (messages) => ({ messages, model: "my-model" }),
    onComplete: (message) => console.log("Reply:", message.content),
    onError: (error) => console.error(error),
  });

  return (
    <Chat
      chat={chat}
      title="Support"
      subtitle="Usually replies instantly"
      theme="auto"
      suggestions={["Track my order", "Talk to a human"]}
      allowClear
      style={{ height: 600 }}
    />
  );
};
```

Because the hook lives in your component, the rest of your app can use the same state too, for example
`chat.messages.length` for a badge, `chat.send("Hi")` from another button, or `chat.clear()` on logout.

**Shortcut:** for quick prototypes you can pass the SSE options straight to Chat and it creates the hook for you:

```bash
<Chat endpoint="/api/chat" title="Support" />
```

#### The chat controller

`<Chat chat={...} />` accepts any object with this shape (`ChatController`). Only `messages`, `isStreaming` and
`send` are required. Chat hides the Stop, Retry, Regenerate and Clear buttons when the matching function is missing.

| Field | Type | Description |
| --- | --- | --- |
| `messages` | `ChatMessage[]` | The conversation: `{ id, role, content, status, createdAt, error }` |
| `isStreaming` | `boolean` | True while a reply is arriving |
| `send` | `(text) => void` | Sends a user message and starts a reply |
| `status` | `"idle" \| "streaming" \| "error"` | Optional overall state |
| `error` | `string \| null` | Optional last error |
| `stop` | `() => void` | Optional, cancels the reply |
| `retry` | `() => void` | Optional, retries a failed reply |
| `regenerate` | `() => void` | Optional, replaces the last reply |
| `clear` | `() => void` | Optional, clears the conversation |

#### Using another transport

`useChat` handles the state, and a transport only moves text. A transport receives the conversation and streams the
reply back through `onToken`. Resolve when the reply is complete, throw to show an error, and stop when `signal`
is aborted.

```bash
import { Chat, useChat, ChatTransport } from "ghewar";

const mockTransport: ChatTransport = async (messages, { signal, onToken }) => {
  for (const word of "Hello from a mock backend".split(" ")) {
    if (signal.aborted) return;
    await new Promise((r) => setTimeout(r, 100));
    onToken(word + " ");
  }
};

const Demo = () => {
  const chat = useChat({ transport: mockTransport });
  return <Chat chat={chat} title="Demo" />;
};
```

`createSSETransport(options)` is the transport `useSSEChat` uses, if you want to wrap or combine it.

#### Chips and approve / reject cards

An assistant message is a list of **parts**. Text streams in as usual, and the server can add structured parts with
named SSE events. Servers that only send text keep working unchanged.

```bash
data: {"content": "Sorry, I am still learning. Try one of these:"}

event: chips
data: {"chips": [
  {"label": "Know account balance"},
  {"label": "Help centre", "type": "link", "value": "https://example.com/help"},
  {"label": "Talk to an agent", "type": "action", "id": "handoff"}
]}

event: confirm
data: {"id": "tx-1", "title": "Transfer 5,000 to Rahul", "details": {"Amount": "5,000", "To": "Rahul ••9876"},
       "approveLabel": "Approve", "rejectLabel": "Cancel", "danger": false, "expiresAt": 1765000000000}

data: [DONE]
```

| Part | Fields | Behavior |
| --- | --- | --- |
| `text` | `text` | Rendered as Markdown in a bubble. |
| `chips` | `chips: { label, value?, type?: "message" \| "link" \| "action", id? }[]` | `message` sends the value as the user's message, `link` opens a new tab, `action` sends a structured action. Only the latest reply's chips are active, older ones fade. Disabled while streaming, at most 2 rows with a "More options" button, arrow keys move between chips. |
| `confirm` | `id, title, details?, approveLabel?, rejectLabel?, danger?, expiresAt?` | Locks after one tap and shows "Approved · 12:31 PM" or "Rejected". Shows "Expired" after `expiresAt`. While it waits, typing is blocked with a hint (`confirmBlocksInput={false}` to allow typing). Focus moves to the card, and screen readers announce it and the outcome. |
| anything else | your own fields | Drawn by your renderer, or skipped if there is none. |

Use `event: part` with `data: {"type": "...", ...}` to send any part type, or change the event names with the
`partEvents` and `parsePart` options of `useSSEChat`.

**Actions go back as data, not text.** Tapping an action chip or approving a card adds a user message with an
`action` field, and the default request body includes it:

```bash
{ "role": "user", "content": "", "action": { "type": "confirm", "id": "tx-1", "value": "approved" } }
```

`onAction` sees every chip tap and decision first. Return `false` to handle one yourself (for example, navigate
inside your app) and stop the default behavior:

```bash
<Chat
  chat={chat}
  defaultChips={[{ label: "Check balance" }, { label: "Transfer money" }]}
  onAction={(action) => {
    analytics.track("chat_action", action);
    if (action.type === "chip" && action.id === "open-settings") {
      navigate("/settings");
      return false;
    }
  }}
/>
```

**Custom part types.** Every part is drawn by a renderer picked by its `type`. Override a built-in one or add your
own with `renderers`. `ChipList`, `ConfirmCard` and `ChatMarkdown` are exported so custom renderers can reuse them.

```bash
import { Chat, ChatPartRendererProps } from "ghewar";

const OrderCard = ({ part, onAction }: ChatPartRendererProps<any>) => (
  <div className="order-card">
    Order {part.orderId}: {part.status}
    <button onClick={() => onAction({ type: "track", id: part.orderId })}>Track</button>
  </div>
);

<Chat chat={chat} renderers={{ order: OrderCard }} />;
```

A transport that is not SSE adds parts through `onPart` in its context, next to `onToken`.

#### SSE format

The server should answer with `Content-Type: text/event-stream`. By default each `data:` line can be plain text,
OpenAI style JSON (`choices[0].delta.content`) or `{ "content" | "text" | "delta" | "token": "..." }`, and
`data: [DONE]` ends the reply. Use `parseChunk` and `isDone` for other formats.

The SSE transport uses `fetch` and reads the response stream itself instead of `EventSource`, because
`EventSource` can only send GET requests without custom headers or a body.

#### Layout options

```bash
// A floating support widget in the bottom-right corner
<Chat chat={chat} position="overlay" size="small" title="Support" />

// A full-page assistant with messages listed one after another
<Chat chat={chat} size="full" layout="sequential" showAvatars={false} />
```

| Prop | Values | Default | Description |
| --- | --- | --- | --- |
| `size` | `"small" \| "medium" \| "full"` | `"small"` for overlays | small is 380 x 600, medium is 480 x 720, full fills its container (or the screen for overlays). Inline chats with no size fill the width at 560px tall. |
| `position` | `"inline" \| "overlay"` | `"inline"` | inline sits in the page. overlay floats above the page in a corner. |
| `placement` | `"bottom-right" \| "bottom-left"` | `"bottom-right"` | Corner used by overlays and the launcher. |
| `layout` | `"conversational" \| "sequential"` | `"conversational"` | conversational puts the assistant on the left and the user on the right. sequential lists every message on the left. |
| `showHeader` | `boolean` | on for overlays or when `title` is set | Title bar with minimize and close buttons. |
| `showAvatars` | `boolean` | `true` | User and assistant icons next to messages and in the header. |
| `showUserAvatar` | `boolean` | `false` | Also show the icon next to the user's own messages. By default only the assistant has one, so user bubbles sit flush right. |
| `allowMinimize` / `allowClose` | `boolean` | on for overlays | Show the minimize and close buttons. Close also shows when `onClose` is set. |
| `onMinimize` / `onRestore` / `onClose` | `() => void` | | Called when the user minimizes, reopens or closes the chat. |
| `open` | `boolean` | | Controls visibility yourself. If unset, the close button hides the chat. |
| `defaultMinimized` | `boolean` | `false` | Start minimized. |
| `showLauncher` / `launcherIcon` | `boolean` / `ReactNode` | `true` | Round button shown while an overlay is minimized, with a badge for new replies. |

On screens narrower than 520px, overlays open full screen. The conversation is kept while the chat is minimized,
because the state lives in the hook.

#### UI features and props

Features: streaming replies with a typing indicator, Markdown with copyable code blocks, avatars and
timestamps, copy and regenerate buttons, retry on errors, a Stop button (or Esc), auto-scroll that pauses
when the user scrolls up, an auto-growing input (Enter to send, Shift+Enter for a new line), suggestion
chips, light, dark and auto themes, a layout that adapts to narrow containers, and screen reader support.

UI props: `title`, `subtitle`, `theme` (`"light" | "dark" | "auto"`), `assistantName`, `userName`,
`assistantAvatar`, `userAvatar`, `showAvatars`, `showUserAvatar`, `showTimestamps`, `formatTimestamp`, `markdown`,
`renderMessage`, `renderers`, `onAction`, `defaultChips`, `confirmBlocksInput`, `suggestions`, `emptyState`, `allowCopy`, `allowRegenerate`, `allowClear`, `autoFocus`,
`maxLength`, `footer`, `disabled`, `className` and `style`.

Colors are CSS custom properties, so you can match your brand without touching the component:

```bash
.my-chat {
  --chat-primary: #2563eb;
  --chat-user-bubble: #2563eb;
  --chat-radius: 12px;
}
```

## License
This project is licensed under the MIT License. See the LICENSE file for details.


## Author
Biswajit Sundara