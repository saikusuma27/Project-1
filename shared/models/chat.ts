import { z } from "zod";

export const conversations = z.object({
  _id: z.string().regex(/^[a-fA-F0-9]{24}$/, "Invalid ObjectId").optional(),
  title: z.string(),
  createdAt: z.date().default(() => new Date()),
});

export const messages = z.object({
  _id: z.string().regex(/^[a-fA-F0-9]{24}$/, "Invalid ObjectId").optional(),
  conversationId: z.string(),
  role: z.string(),
  content: z.string(),
  createdAt: z.date().default(() => new Date()),
});

export const insertConversationSchema = conversations.omit({
  _id: true,
  createdAt: true,
});

export const insertMessageSchema = messages.omit({
  _id: true,
  createdAt: true,
});

export type Conversation = z.infer<typeof conversations>;
export type InsertConversation = z.infer<typeof insertConversationSchema>;
export type Message = z.infer<typeof messages>;
export type InsertMessage = z.infer<typeof insertMessageSchema>;
