/**
 * Remove `.next/dev` antes do `next build`.
 * Tipos gerados em dev podem ficar desatualizados em relação a `.next/types` e
 * causam falha no typecheck (LayoutRoutes divergentes entre os dois conjuntos).
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const devDir = path.join(root, '.next', 'dev');

try {
  fs.rmSync(devDir, { recursive: true, force: true });
} catch {
  /* diretório ausente ou permissão — ignorar */
}
