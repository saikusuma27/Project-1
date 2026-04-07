import { db } from "../../db";
import { conversations, messages } from "@shared/models/chat";
import { ObjectId } from "mongodb";

export interface IChatStorage {
  getConversation(id: string): Promise<any | undefined>;
  getAllConversations(): Promise<any[]>;
  createConversation(title: string): Promise<any>;
  deleteConversation(id: string): Promise<void>;
  getMessagesByConversation(conversationId: string): Promise<any[]>;
  createMessage(conversationId: string, role: string, content: string): Promise<any>;
}

export const chatStorage: IChatStorage = {
  async getConversation(id: string) {
    if (!ObjectId.isValid(id)) {
      throw new Error("Invalid conversation ID");
    }
    const conversationsCollection = db.collection("conversations");
    const objectId = new ObjectId(id);
    const conversation = await conversationsCollection.findOne({ _id: objectId });
    return conversation ? { ...conversation, _id: conversation._id.toString() } : undefined;
  },

  async getAllConversations() {
    const conversationsCollection = db.collection("conversations");
    const results = await conversationsCollection
      .find({})
      .sort({ createdAt: -1 })
      .toArray();
    return results.map((doc: any) => ({
      ...doc,
      _id: doc._id.toString(),
    }));
  },

  async createConversation(title: string) {
    const conversationsCollection = db.collection("conversations");
    const doc = {
      title,
      createdAt: new Date(),
    };
    const result = await conversationsCollection.insertOne(doc);
    return {
      _id: result.insertedId.toString(),
      ...doc,
    };
  },

  async deleteConversation(id: string) {
    if (!ObjectId.isValid(id)) {
      throw new Error("Invalid conversation ID");
    }
    const conversationsCollection = db.collection("conversations");
    const messagesCollection = db.collection("messages");
    const objectId = new ObjectId(id);
    
    // Delete all messages in the conversation
    await messagesCollection.deleteMany({ conversationId: id });
    // Delete the conversation
    await conversationsCollection.deleteOne({ _id: objectId });
  },

  async getMessagesByConversation(conversationId: string) {
    const messagesCollection = db.collection("messages");
    const results = await messagesCollection
      .find({ conversationId })
      .sort({ createdAt: 1 })
      .toArray();
    return results.map((doc: any) => ({
      ...doc,
      _id: doc._id.toString(),
    }));
  },

  async createMessage(conversationId: string, role: string, content: string) {
    const messagesCollection = db.collection("messages");
    const doc = {
      conversationId,
      role,
      content,
      createdAt: new Date(),
    };
    const result = await messagesCollection.insertOne(doc);
    return {
      _id: result.insertedId.toString(),
      ...doc,
    };
  },
};
