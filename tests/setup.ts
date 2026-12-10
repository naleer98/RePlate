import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll } from 'vitest';

const directory = mkdtempSync(join(tmpdir(), 'replate-test-'));
process.env.REPLATE_DATA_DIR = join(directory, 'data');
process.env.REPLATE_UPLOADS_DIR = join(directory, 'uploads');

afterAll(() => rmSync(directory, { recursive: true, force: true }));
