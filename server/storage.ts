import { ObjectId } from "mongodb";
import { db } from "./db";
import type {
  InsertTranslation,
  InsertUser,
  SafeUser,
  Translation,
  User,
} from "@shared/schema";

function mapUser(doc: any): User {
  return {
    _id: doc._id?.toString(),
    name: doc.name,
    email: doc.email,
    passwordHash: doc.passwordHash,
    createdAt: doc.createdAt,
  };
}

function mapTranslation(doc: any): Translation {
  return {
    _id: doc._id?.toString(),
    userId: doc.userId?.toString(),
    inputType: doc.inputType,
    requestedMode: doc.requestedMode,
    resolvedMode: doc.resolvedMode,
    practiceMode: doc.practiceMode,
    sourceLanguage: doc.sourceLanguage,
    detectedLanguage: doc.detectedLanguage,
    targetLanguage: doc.targetLanguage,
    sourceText: doc.sourceText,
    correctedText: doc.correctedText,
    translatedText: doc.translatedText,
    englishTranslation: doc.englishTranslation,
    teluguTranslation: doc.teluguTranslation,
    pronunciationScore: doc.pronunciationScore ?? null,
    accuracyScore: doc.accuracyScore ?? null,
    fluencyScore: doc.fluencyScore ?? null,
    completenessScore: doc.completenessScore ?? null,
    pronunciationFeedback: doc.pronunciationFeedback ?? null,
    pronunciationCategory: doc.pronunciationCategory ?? null,
    wordFeedback: doc.wordFeedback ?? [],
    englishAudio: doc.englishAudio ?? null,
    teluguAudio: doc.teluguAudio ?? null,
    correctedAudio: doc.correctedAudio ?? null,
    translatedAudio: doc.translatedAudio ?? null,
    createdAt: doc.createdAt,
  };
}

export interface IStorage {
  findUserByEmail(email: string): Promise<User | null>;
  findUserById(id: string): Promise<User | null>;
  createUser(user: InsertUser): Promise<User>;
  getTranslationsByUserId(userId: string): Promise<Translation[]>;
  createTranslation(translation: InsertTranslation): Promise<Translation>;
}

export class DatabaseStorage implements IStorage {
  private get usersCollection() {
    return db.collection("users");
  }

  private get translationsCollection() {
    return db.collection("translations");
  }

  async findUserByEmail(email: string): Promise<User | null> {
    const doc = await this.usersCollection.findOne({
      email: email.trim().toLowerCase(),
    });
    return doc ? mapUser(doc) : null;
  }

  async findUserById(id: string): Promise<User | null> {
    if (!ObjectId.isValid(id)) {
      return null;
    }

    const doc = await this.usersCollection.findOne({ _id: new ObjectId(id) });
    return doc ? mapUser(doc) : null;
  }

  async createUser(user: InsertUser): Promise<User> {
    const doc = {
      ...user,
      email: user.email.trim().toLowerCase(),
      createdAt: new Date(),
    };

    const result = await this.usersCollection.insertOne(doc);
    return {
      _id: result.insertedId.toString(),
      ...doc,
    };
  }

  async getTranslationsByUserId(userId: string): Promise<Translation[]> {
    if (!ObjectId.isValid(userId)) {
      return [];
    }

    const results = await this.translationsCollection
      .find({ userId: new ObjectId(userId) })
      .sort({ createdAt: -1 })
      .limit(30)
      .toArray();

    return results.map(mapTranslation);
  }

  async createTranslation(translation: InsertTranslation): Promise<Translation> {
    const doc = {
      ...translation,
      userId: new ObjectId(translation.userId),
      createdAt: new Date(),
    };

    const result = await this.translationsCollection.insertOne(doc);
    return mapTranslation({
      _id: result.insertedId,
      ...doc,
    });
  }
}

export function toSafeUser(user: User): SafeUser {
  return {
    _id: user._id,
    name: user.name,
    email: user.email,
    createdAt: user.createdAt,
  };
}

export const storage = new DatabaseStorage();
