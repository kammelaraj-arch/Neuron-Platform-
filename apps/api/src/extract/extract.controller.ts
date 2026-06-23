// Auto-fill a record from a photo of the document. POST /records/extract takes the image + the
// type's field list, resolves the caller's fabric Document-OCR provider (admin-configured per
// fabric — nothing in env), runs vision extraction, and returns the field values for the user to
// VERIFY before saving. If no provider is configured the endpoint returns { configured: false }
// so the UI shows a clear "not set up" state (never fakes a result).

import { Body, Controller, Post, UseGuards, BadRequestException } from '@nestjs/common';
import { AuthGuard, CurrentUser } from '../auth/auth.guard';
import type { Principal } from '../auth/auth.service';
import { SettingsService, isFabric, type Fabric } from '../settings/settings.service';
import { extractFields, type ExtractField } from './extract.providers';

interface ExtractBody { type?: string; country?: string; imageBase64?: string; mime?: string; fields?: ExtractField[] }

@Controller('records')
@UseGuards(AuthGuard)
export class ExtractController {
  constructor(private readonly settings: SettingsService) {}

  @Post('extract')
  async extract(@CurrentUser() p: Principal, @Body() body: ExtractBody) {
    if (!body?.imageBase64 || !body.type) throw new BadRequestException('image and type are required');
    const fabric: Fabric = body.country && isFabric(body.country) ? body.country : p.region;
    // Provider defaults to the FREE in-process Tesseract — so auto-fill works out of the box with
    // no configuration. An admin can switch a fabric to openai/anthropic (with a key) for higher
    // accuracy; those require a key, Tesseract does not.
    const provider = ((await this.settings.resolveByKind(fabric, 'document_ai', 'provider')) || 'tesseract').toLowerCase();
    const apiKey = (await this.settings.resolveByKind(fabric, 'document_ai', 'api_key')) || '';
    if (provider !== 'tesseract' && !apiKey) return { configured: false, fields: {} as Record<string, string> };
    const model = (await this.settings.resolveByKind(fabric, 'document_ai', 'model')) || '';
    const endpoint = await this.settings.resolveByKind(fabric, 'document_ai', 'endpoint');
    try {
      const fields = await extractFields({
        provider, apiKey, model, ...(endpoint ? { endpoint } : {}),
        imageBase64: body.imageBase64, mime: body.mime || 'image/jpeg',
        docType: body.type, fields: (body.fields ?? []).slice(0, 60),
      });
      return { configured: true, provider, fields };
    } catch (e) {
      return { configured: true, provider, fields: {} as Record<string, string>, error: e instanceof Error ? e.message : 'extraction failed' };
    }
  }
}
