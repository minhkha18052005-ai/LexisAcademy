import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { mkdir, readFile, unlink, writeFile } from 'node:fs/promises';
import { join, resolve, sep } from 'node:path';

export type IncomingLearningFile = {
  originalname: string;
  size: number;
  buffer: Buffer;
};

export type StoredLearningFile = {
  storageKey: string;
  originalFilename: string;
  mimeType: string;
  fileSize: number;
};

const MAX_FILE_SIZE = 15 * 1024 * 1024;
const signatureByExtension: Record<string, { mimeType: string; matches: (bytes: Buffer) => boolean }> = {
  '.pdf': {
    mimeType: 'application/pdf',
    matches: (bytes) => bytes.subarray(0, 5).toString('ascii') === '%PDF-',
  },
  '.png': {
    mimeType: 'image/png',
    matches: (bytes) => bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])),
  },
  '.jpg': {
    mimeType: 'image/jpeg',
    matches: (bytes) => bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff,
  },
  '.jpeg': {
    mimeType: 'image/jpeg',
    matches: (bytes) => bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff,
  },
  '.docx': {
    mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    matches: (bytes) => bytes.length >= 4 && bytes[0] === 0x50 && bytes[1] === 0x4b && bytes[2] === 0x03 && bytes[3] === 0x04,
  },
};

@Injectable()
export class LearningFilesService {
  private readonly storageDirectory = join(__dirname, '../../var/private-uploads');

  async store(file?: IncomingLearningFile): Promise<StoredLearningFile> {
    if (!file?.buffer?.length) {
      throw new BadRequestException('Vui lòng đính kèm tệp PDF, ảnh PNG/JPG hoặc DOCX');
    }
    if (file.size > MAX_FILE_SIZE || file.buffer.length > MAX_FILE_SIZE) {
      throw new BadRequestException('Tệp không được vượt quá 15 MB');
    }

    const cleanedName = this.cleanFilename(file.originalname);
    const extension = this.extensionFromFilename(cleanedName);
    const signature = signatureByExtension[extension];
    if (!signature || !signature.matches(file.buffer)) {
      throw new BadRequestException('Loại tệp không được hỗ trợ hoặc nội dung tệp không hợp lệ');
    }

    const storageKey = randomUUID();
    await mkdir(this.storageDirectory, { recursive: true, mode: 0o700 });
    await writeFile(this.filePath(storageKey), file.buffer, { flag: 'wx', mode: 0o600 });
    return {
      storageKey,
      originalFilename: cleanedName,
      mimeType: signature.mimeType,
      fileSize: file.buffer.length,
    };
  }

  async read(storageKey: string) {
    try {
      const buffer = await readFile(this.filePath(storageKey));
      return buffer;
    } catch (error) {
      if (typeof error === 'object' && error !== null && 'code' in error && error.code === 'ENOENT') {
        throw new NotFoundException('Không tìm thấy tệp');
      }
      throw error;
    }
  }

  async remove(storageKey: string) {
    try {
      await unlink(this.filePath(storageKey));
    } catch (error) {
      if (!(typeof error === 'object' && error !== null && 'code' in error && error.code === 'ENOENT')) {
        throw error;
      }
    }
  }

  private filePath(storageKey: string) {
    if (
      !/^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/.test(storageKey) ||
      storageKey.includes('..')
    ) {
      throw new BadRequestException('Mã tệp không hợp lệ');
    }
    const root = resolve(this.storageDirectory);
    const target = resolve(root, storageKey);
    if (!target.startsWith(`${root}${sep}`)) {
      throw new BadRequestException('Đường dẫn tệp không hợp lệ');
    }
    return target;
  }

  private extensionFromFilename(filename: string) {
    const extension = filename.slice(filename.lastIndexOf('.')).toLocaleLowerCase('en-US');
    return extension;
  }

  private cleanFilename(value: string) {
    const filename = value.replace(/\\/g, '/').split('/').pop()?.replace(/[\u0000-\u001f\u007f]/g, '').trim();
    if (!filename || filename === '.' || filename === '..') {
      throw new BadRequestException('Tên tệp không hợp lệ');
    }
    const safe = [...filename].slice(-255).join('');
    if (!signatureByExtension[this.extensionFromFilename(safe)]) {
      throw new BadRequestException('Chỉ chấp nhận tệp PDF, PNG, JPG hoặc DOCX');
    }
    return safe;
  }
}
