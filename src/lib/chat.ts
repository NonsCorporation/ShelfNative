// Chat payloads (GET /api/chats, /api/chats/:id/messages) as the web client's
// chatService defines them.
export interface ChatParticipant {
  user_id: number;
  role: 'admin' | 'member';
  username: string;
  name: string;
  avatar_url?: string;
}

export interface ChatMessage {
  id: number;
  chat_id: number;
  sender_id: number;
  content: string;
  created_at: number;
  reply_to_id?: number;
  edited_at?: number;
  deleted_at?: number;
  /** Client-only: still being sent. */
  pending?: boolean;
}

export interface Chat {
  id: number;
  uuid?: string;
  type: 'direct' | 'group';
  title: string;
  avatar_url?: string;
  updated_at: number;
  participants: ChatParticipant[];
  last_message?: ChatMessage;
  unread_count: number;
}

/** The name/avatar a chat is shown with: a group's own, or the other person in a direct chat. */
export function chatIdentity(chat: Chat, meId: number | undefined): { name: string; avatar?: string } {
  if (chat.type === 'group') return { name: chat.title, avatar: chat.avatar_url };
  const other = chat.participants.find((p) => p.user_id !== meId) ?? chat.participants[0];
  return { name: other?.name || other?.username || chat.title, avatar: other?.avatar_url };
}
