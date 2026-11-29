// Logical paths stay decoded for index editing; URLs are encoded only at fetch.
export const NN_DATA_ROOT = 'modules/nomina-dialects/data';
const NN_LEGACY_DATA_ROOT = 'modules/nomina-names/data';

/* Accept one immediate data subdirectory, or '.' for the existing data root. */
export function NormalizeSourceFolder(folderName = '.') {
  if (typeof folderName !== 'string') throw new Error('Invalid name data folder');
  const normalizedFolder = folderName.trim();
  if (normalizedFolder === '' || normalizedFolder === '.') return '.';
  if (normalizedFolder === '..' || /[\\/\x00-\x1f<>:"|?*%#]/u.test(normalizedFolder) === true || normalizedFolder.endsWith('.') === true) {
    throw new Error('Invalid name data folder');
  }
  return normalizedFolder;
}

export function GetSourceDirectory(folderName = '.') {
  const normalizedFolder = NormalizeSourceFolder(folderName);
  if (normalizedFolder === '.') return NN_DATA_ROOT;
  return NN_DATA_ROOT + '/' + normalizedFolder;
}

export function EncodeSourcePath(filePath) {
  return filePath.split('/').map(pathPart => encodeURIComponent(pathPart)).join('/');
}

/* Relocate old module/data references into the selected source. References to
 * other modules remain valid extensions; relative references stay inside it.
 */
export function ResolveSourceFile(filePath, folderName = '.') {
  if (typeof filePath !== 'string' || filePath.length === 0) throw new Error('Invalid name data path');
  let logicalPath;
  try { logicalPath = decodeURIComponent(filePath); }
  catch { throw new Error('Invalid name data path'); }
  if (/[\\\x00-\x1f?#]/u.test(logicalPath) === true || /^[a-z]+:/i.test(logicalPath) === true || logicalPath.startsWith('/') === true) throw new Error('Invalid name data path');
  const pathParts = logicalPath.split('/');
  if (pathParts.some(pathPart => pathPart === '..' || pathPart === '' || pathPart === '.') === true) throw new Error('Invalid name data path');
  const sourceDirectory = GetSourceDirectory(folderName);
  if (logicalPath.startsWith(NN_LEGACY_DATA_ROOT + '/') === true) {
    logicalPath = NN_DATA_ROOT + logicalPath.slice(NN_LEGACY_DATA_ROOT.length);
  }
  if (logicalPath.startsWith(sourceDirectory + '/') === true && folderName !== '.') return logicalPath;
  if (logicalPath.startsWith(NN_DATA_ROOT + '/') === true) logicalPath = logicalPath.slice(NN_DATA_ROOT.length + 1);
  else if (logicalPath.startsWith('modules/') === true || logicalPath.startsWith('systems/') === true || logicalPath.startsWith('worlds/') === true) return logicalPath;
  if (logicalPath.startsWith('data/') === true) logicalPath = logicalPath.slice(5);
  return sourceDirectory + '/' + logicalPath;
}

export function GetSourceExportPath(filePath, folderName = '.') {
  const logicalPath = ResolveSourceFile(filePath, folderName);
  return logicalPath.slice('modules/nomina-dialects/'.length);
}
