import mongoose, { Document, Model } from 'mongoose';

export type TelegramCodeType = 'connect' | 'approval';
export type TelegramDecision = 'accept' | 'decline';

export interface ITelegramCode extends Document {
  code: string;
  type: TelegramCodeType;
  user: mongoose.Types.ObjectId;
  chatId?: number | null;
  used: boolean;
  usedAt?: Date | null;
  decision?: TelegramDecision | null;
  expiresAt: Date;
  metadata?: Record<string, unknown>;
  createdAt: Date;
  updatedAt: Date;
}

const telegramCodeSchema = new mongoose.Schema<ITelegramCode>(
  {
    code: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    type: {
      type: String,
      enum: ['connect', 'approval'],
      required: true,
    },
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    chatId: {
      type: Number,
      default: null,
    },
    used: {
      type: Boolean,
      default: false,
    },
    usedAt: {
      type: Date,
      default: null,
    },
    decision: {
      type: String,
      enum: ['accept', 'decline'],
      default: null,
    },
    expiresAt: {
      type: Date,
      required: true,
      index: { expireAfterSeconds: 86400 },
    },
    metadata: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
  },
  {
    timestamps: true,
  }
);

const TelegramCode: Model<ITelegramCode> = mongoose.model<ITelegramCode>(
  'TelegramCode',
  telegramCodeSchema
);
export default TelegramCode;
