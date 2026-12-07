const DRIVE_URL = process.env.NEXT_PUBLIC_DRIVE_BRIDGE_URL || '';

export interface DriveFolderResult {
  ok: boolean;
  folderId?: string;
  folderUrl?: string;
  error?: string;
}

export interface DriveUploadResult {
  ok: boolean;
  fileId?: string;
  fileUrl?: string;
  folderId?: string;
  folderUrl?: string;
  error?: string;
}

// 1. Crea la carpeta personal del empleado en Google Drive
export async function crearCarpetaEmpleadoDrive(
  numero_colaborador: string,
  nombre_completo: string
): Promise<DriveFolderResult> {
  if (!DRIVE_URL) {
    return { ok: false, error: 'Falta configurar NEXT_PUBLIC_DRIVE_BRIDGE_URL en .env.local' };
  }

  const res = await fetch(DRIVE_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify({
      action: 'createFolder',
      numero_colaborador,
      nombre_completo,
    }),
  });

  return res.json();
}

// 2. Sube un archivo a la carpeta de Drive del empleado y borra la versión previa si existe
export async function subirArchivoADrive(params: {
  file: File;
  numero_colaborador: string;
  nombre_completo: string;
  folderId?: string;
  previousFileId?: string;
  tipoDoc: string;
}): Promise<DriveUploadResult> {
  if (!DRIVE_URL) {
    return { ok: false, error: 'Falta configurar NEXT_PUBLIC_DRIVE_BRIDGE_URL en .env.local' };
  }

  const base64 = await fileToBase64(params.file);
  const extension = params.file.name.split('.').pop() || 'pdf';
  const fileName = `${params.tipoDoc.toUpperCase()}_${params.numero_colaborador}.${extension}`;

  const res = await fetch(DRIVE_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify({
      action: 'uploadFile',
      folderId: params.folderId || '',
      previousFileId: params.previousFileId || '',
      numero_colaborador: params.numero_colaborador,
      nombre_completo: params.nombre_completo,
      fileName,
      mimeType: params.file.type,
      base64,
    }),
  });

  return res.json();
}

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = reader.result as string;
      resolve(result.split(',')[1]);
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}