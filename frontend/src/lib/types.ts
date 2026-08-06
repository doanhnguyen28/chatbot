export interface User {
  id: string;
  email: string;
  name: string;
  role: "user" | "admin";
}

export interface Conversation {
  _id: string;
  title: string;
  pinned?: boolean;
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
  scope: "global" | "private";
  kind?: "knowledge" | "template" | "generated";
  conversationId?: string;
  createdAt: string;
}

export interface Proposal {
  _id: string;
  fileName: string;
  status: "processing" | "done" | "failed";
  requirements?: string;
  templateDocId?: string;
  resultFileName?: string;
  error?: string;
  createdAt: string;
}
