// A small ZIP writer for UTF-8 JSON files. Stored entries need no external library.
const NN_ZIP_FLAGS = 0x0800;
const NN_ZIP_DATE = 33;

/* Calculate the standard ZIP CRC-32 checksum for a Uint8Array. */
export function CalculateArchiveCrc(byteValues) {
  let checksumValue = 0xffffffff;
  for (const byteValue of byteValues) {
    checksumValue ^= byteValue;
    for (let bitIndex = 0; bitIndex < 8; bitIndex++) {
      if ((checksumValue & 1) === 1) checksumValue = (checksumValue >>> 1) ^ 0xedb88320;
      else checksumValue >>>= 1;
    }
  }
  return (checksumValue ^ 0xffffffff) >>> 0;
}

/* Package {Path, Content}[] into a Uint8Array containing an ordinary ZIP archive.
 * Paths are relative, UTF-8 encoded, and must not escape the extraction directory.
 */
export function CreateJsonArchive(exportFiles) {
  const textEncoder = new TextEncoder();
  const localChunks = [];
  const centralChunks = [];
  let localOffset = 0;
  let centralLength = 0;
  if (exportFiles.length > 65535) throw new Error('Too many archive entries');
  for (const exportFile of exportFiles) {
    if (/^[a-z]:|^[/\\]|\\/i.test(exportFile.Path) === true || exportFile.Path.split('/').includes('..') === true) {
      throw new Error('Unsafe archive path');
    }
    const filenameBytes = textEncoder.encode(exportFile.Path);
    const contentBytes = textEncoder.encode(exportFile.Content);
    const checksumValue = CalculateArchiveCrc(contentBytes);
    const localHeader = new Uint8Array(30 + filenameBytes.length);
    const localView = new DataView(localHeader.buffer);
    localView.setUint32(0, 0x04034b50, true);
    localView.setUint16(4, 20, true);
    localView.setUint16(6, NN_ZIP_FLAGS, true);
    localView.setUint16(12, NN_ZIP_DATE, true);
    localView.setUint32(14, checksumValue, true);
    localView.setUint32(18, contentBytes.length, true);
    localView.setUint32(22, contentBytes.length, true);
    localView.setUint16(26, filenameBytes.length, true);
    localHeader.set(filenameBytes, 30);
    localChunks.push(localHeader, contentBytes);

    const centralHeader = new Uint8Array(46 + filenameBytes.length);
    const centralView = new DataView(centralHeader.buffer);
    centralView.setUint32(0, 0x02014b50, true);
    centralView.setUint16(4, 20, true);
    centralView.setUint16(6, 20, true);
    centralView.setUint16(8, NN_ZIP_FLAGS, true);
    centralView.setUint16(14, NN_ZIP_DATE, true);
    centralView.setUint32(16, checksumValue, true);
    centralView.setUint32(20, contentBytes.length, true);
    centralView.setUint32(24, contentBytes.length, true);
    centralView.setUint16(28, filenameBytes.length, true);
    centralView.setUint32(42, localOffset, true);
    centralHeader.set(filenameBytes, 46);
    centralChunks.push(centralHeader);
    centralLength += centralHeader.length;
    localOffset += localHeader.length + contentBytes.length;
  }
  const endHeader = new Uint8Array(22);
  const endView = new DataView(endHeader.buffer);
  endView.setUint32(0, 0x06054b50, true);
  endView.setUint16(8, exportFiles.length, true);
  endView.setUint16(10, exportFiles.length, true);
  endView.setUint32(12, centralLength, true);
  endView.setUint32(16, localOffset, true);
  const archiveBytes = new Uint8Array(localOffset + centralLength + endHeader.length);
  let writeOffset = 0;
  for (const archiveChunk of [...localChunks, ...centralChunks, endHeader]) {
    archiveBytes.set(archiveChunk, writeOffset);
    writeOffset += archiveChunk.length;
  }
  return archiveBytes;
}
