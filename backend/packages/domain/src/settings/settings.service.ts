import { Injectable } from '@nestjs/common';
import { SystemSettingModel } from '@nairacloud/mongoose';

@Injectable()
export class SettingsService {
  async all() {
    const rows = await SystemSettingModel.find();
    return Object.fromEntries(rows.map((r) => [r.key, r.value]));
  }

  async patch(entries: Record<string, unknown>) {
    for (const [key, value] of Object.entries(entries)) {
      await SystemSettingModel.findOneAndUpdate(
        { key },
        { key, value, updatedAt: new Date() },
        { upsert: true },
      );
    }
    return this.all();
  }
}
