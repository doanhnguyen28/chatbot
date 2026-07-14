export interface User {
  id: string;
  email: string;
  name: string;
}

export interface Conversation {
  _id: string;
  title: string;
  updatedAt: string;
}

export interface Source {
  fileName: string;
  chunkIndex: number;
  score: number;
}

export interface Message {
  _id: string;
  conversationId: string;
  role: "user" | "assistant";
  content: string;
  sources?: Source[];
  suggestions?: string[];
  createdAt: string;
}

export interface Doc {
  _id: string;
  fileName: string;
  size: number;
  status: "uploaded" | "processing" | "indexed" | "failed";
  chunkCount: number;
  createdAt: string;
}
