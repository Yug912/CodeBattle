import mongoose from 'mongoose';

/** How many emails the server sent on one day (UTC), so it stays under the mail provider's daily limit */
const mailDaySchema = new mongoose.Schema(
  {
    _id: { type: String }, // 'YYYY-MM-DD'
    count: { type: Number, default: 0 },
    full: { type: Boolean, default: false }, // the provider refused: no more today
    alerts: { type: [String], default: [] }, // alert kinds already emailed to ALERT_EMAIL today
  },
  { versionKey: false },
);

export const MailDay = mongoose.model('MailDay', mailDaySchema);
