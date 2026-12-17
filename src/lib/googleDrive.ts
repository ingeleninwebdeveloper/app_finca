export const MILK_EXCEL_FILENAME = 'Finca_El_Retiro_Leche.xlsx';
export const COWS_EXCEL_FILENAME = 'Finca_El_Retiro_Vacas.xlsx';
export const CALVES_EXCEL_FILENAME = 'Finca_El_Retiro_Crias.xlsx';
export const EXPENSES_EXCEL_FILENAME = 'Finca_El_Retiro_Gastos.xlsx';
export const INCOMES_EXCEL_FILENAME = 'Finca_El_Retiro_Ingresos.xlsx';
export const INVESTMENTS_EXCEL_FILENAME = 'Finca_El_Retiro_Inversiones.xlsx';

const EXCEL_MIME =
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

export interface DrivePermission {
  id: string;
  type: 'user' | 'group' | 'domain' | 'anyone';
  role: 'owner' | 'organizer' | 'fileOrganizer' | 'writer' | 'commenter' | 'reader';
  emailAddress?: string;
  displayName?: string;
}

export interface DriveFileResult {
  id: string;
  name: string;
  webViewLink?: string;
  modifiedTime?: string;
  ownedByMe?: boolean;
  shared?: boolean;
  capabilities?: {
    canEdit?: boolean;
    canShare?: boolean;
  };
  owners?: Array<{
    displayName?: string;
    emailAddress?: string;
  }>;
}

export class DriveAuthError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'DriveAuthError';
  }
}

export function extractDriveFileId(rawInput: string): string {
  const trimmed = rawInput.trim();
  if (!trimmed) return '';

  const dMatch = /\/d\/([a-zA-Z0-9_-]{10,})/.exec(trimmed);
  if (dMatch) return dMatch[1];

  const idParamMatch = /[?&]id=([a-zA-Z0-9_-]{10,})/.exec(trimmed);
  if (idParamMatch) return idParamMatch[1];

  if (/^[a-zA-Z0-9_-]{10,}$/.test(trimmed)) {
    return trimmed;
  }
  return '';
}

async function parseDriveError(res: Response): Promise<string> {
  if (res.status === 401) {
    throw new DriveAuthError(
      'La sesión de Google Drive expiró. Vuelve a iniciar sesión con Google.'
    );
  }
  if (res.status === 403) {
    try {
      const data = await res.json();
      const reason = data?.error?.errors?.[0]?.reason;
      if (
        reason === 'insufficientFilePermissions' ||
        reason === 'cannotModifyInheritedPermissions'
      ) {
        return 'Tu cuenta de Google no tiene permiso de edición sobre este archivo. Pídele al dueño de la finca que te autorice desde la aplicación.';
      }
      return (
        data?.error?.message ||
        'No tienes permiso para acceder o modificar este archivo en Google Drive.'
      );
    } catch {
      return 'No tienes permiso para acceder o modificar este archivo en Google Drive.';
    }
  }
  try {
    const data = await res.json();
    return (
      data?.error?.message ||
      `Error de Google Drive (${res.status}). Intenta de nuevo.`
    );
  } catch {
    return `Error de Google Drive (${res.status}). Intenta de nuevo.`;
  }
}

export const FARM_FOLDER_NAME = 'Finca El Retiro';
const FOLDER_MIME = 'application/vnd.google-apps.folder';

export interface DriveFolderResult {
  id: string;
  name: string;
  webViewLink?: string;
}

const FILE_FIELDS =
  'id,name,webViewLink,modifiedTime,ownedByMe,shared,parents,capabilities(canEdit,canShare),owners(displayName,emailAddress)';

export async function findOrCreateFarmFolder(
  accessToken: string
): Promise<DriveFolderResult> {
  const escapedName = FARM_FOLDER_NAME.replace(/'/g, "\\'");
  const query = encodeURIComponent(
    `name = '${escapedName}' and mimeType = '${FOLDER_MIME}' and trashed = false and 'me' in owners`
  );
  const searchUrl = `https://www.googleapis.com/drive/v3/files?q=${query}&spaces=drive&fields=files(id,name,webViewLink)&pageSize=5`;

  const searchRes = await fetch(searchUrl, {
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
  });

  if (searchRes.ok) {
    const data = (await searchRes.json()) as {files?: DriveFolderResult[]};
    if (data.files && data.files.length > 0) {
      return data.files[0];
    }
  }

  const createRes = await fetch(
    'https://www.googleapis.com/drive/v3/files?fields=id,name,webViewLink',
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        name: FARM_FOLDER_NAME,
        mimeType: FOLDER_MIME,
      }),
    }
  );

  if (!createRes.ok) {
    const msg = await parseDriveError(createRes);
    throw new Error(msg);
  }

  return (await createRes.json()) as DriveFolderResult;
}

async function moveOwnedFileIntoFolderIfInRoot(
  accessToken: string,
  file: DriveFileResult & {parents?: string[]},
  folderId: string
): Promise<void> {
  if (!file.ownedByMe) return;
  if (file.parents && file.parents.includes(folderId)) return;
  try {
    const removeParents =
      file.parents && file.parents.length > 0
        ? `&removeParents=${encodeURIComponent(file.parents.join(','))}`
        : '';
    await fetch(
      `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(
        file.id
      )}?addParents=${encodeURIComponent(folderId)}${removeParents}`,
      {
        method: 'PATCH',
        headers: {
          Authorization: `Bearer ${accessToken}`,
        },
      }
    );
  } catch {
    // No bloqueamos la sincronización si no se pudo mover la carpeta
  }
}

export async function getDriveFileMetadata(
  accessToken: string,
  fileId: string
): Promise<DriveFileResult | null> {
  const url = `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(
    fileId
  )}?fields=${encodeURIComponent(FILE_FIELDS)}&supportsAllDrives=true`;

  const res = await fetch(url, {
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
  });

  if (res.status === 404) return null;
  if (!res.ok) {
    const msg = await parseDriveError(res);
    throw new Error(msg);
  }

  return (await res.json()) as DriveFileResult;
}

export async function findDriveFileByName(
  accessToken: string,
  filename: string
): Promise<DriveFileResult | null> {
  const escapedName = filename.replace(/'/g, "\\'");
  const query = encodeURIComponent(
    `name = '${escapedName}' and trashed = false`
  );
  const url = `https://www.googleapis.com/drive/v3/files?q=${query}&spaces=drive&includeItemsFromAllDrives=true&supportsAllDrives=true&orderBy=modifiedTime desc&fields=files(${encodeURIComponent(
    FILE_FIELDS
  )})&pageSize=10`;

  const res = await fetch(url, {
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
  });

  if (!res.ok) {
    const msg = await parseDriveError(res);
    throw new Error(msg);
  }

  const data = (await res.json()) as {files?: DriveFileResult[]};
  const files = data.files || [];
  if (files.length === 0) return null;

  // Prefer shared editable file or owned editable file
  const editableShared = files.find(
    (f) => f.shared && !f.ownedByMe && f.capabilities?.canEdit !== false
  );
  if (editableShared) return editableShared;

  const editableOwned = files.find((f) => f.capabilities?.canEdit !== false);
  return editableOwned || files[0];
}

export async function downloadDriveExcelBuffer(
  accessToken: string,
  fileId: string
): Promise<ArrayBuffer> {
  const res = await fetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(
      fileId
    )}?alt=media&supportsAllDrives=true`,
    {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    }
  );

  if (!res.ok) {
    const msg = await parseDriveError(res);
    throw new Error(msg);
  }

  return await res.arrayBuffer();
}

async function createDriveExcelFile(
  accessToken: string,
  filename: string,
  blob: Blob,
  folderId?: string
): Promise<DriveFileResult> {
  const metadata: {name: string; mimeType: string; parents?: string[]} = {
    name: filename,
    mimeType: EXCEL_MIME,
    ...(folderId ? {parents: [folderId]} : {}),
  };

  const boundary = `finca_el_retiro_${Date.now()}`;
  const metadataPart =
    `--${boundary}\r\n` +
    `Content-Type: application/json; charset=UTF-8\r\n\r\n` +
    `${JSON.stringify(metadata)}\r\n` +
    `--${boundary}\r\n` +
    `Content-Type: ${EXCEL_MIME}\r\n\r\n`;
  const closingPart = `\r\n--${boundary}--`;

  const multipartBody = new Blob([metadataPart, blob, closingPart], {
    type: `multipart/related; boundary=${boundary}`,
  });

  const res = await fetch(
    `https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=${encodeURIComponent(
      FILE_FIELDS
    )}`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': `multipart/related; boundary=${boundary}`,
      },
      body: multipartBody,
    }
  );

  if (!res.ok) {
    const msg = await parseDriveError(res);
    throw new Error(msg);
  }

  return (await res.json()) as DriveFileResult;
}

async function updateDriveExcelFile(
  accessToken: string,
  fileId: string,
  blob: Blob
): Promise<DriveFileResult | null> {
  const res = await fetch(
    `https://www.googleapis.com/upload/drive/v3/files/${encodeURIComponent(
      fileId
    )}?uploadType=media&supportsAllDrives=true&fields=${encodeURIComponent(
      FILE_FIELDS
    )}`,
    {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': EXCEL_MIME,
      },
      body: blob,
    }
  );

  if (res.status === 404) {
    return null;
  }

  if (!res.ok) {
    const msg = await parseDriveError(res);
    throw new Error(msg);
  }

  return (await res.json()) as DriveFileResult;
}

export async function resolveOrDiscoverDriveFile(params: {
  accessToken: string;
  filename: string;
  existingFileId?: string;
}): Promise<DriveFileResult | null> {
  const {accessToken, filename, existingFileId} = params;
  if (existingFileId) {
    const byId = await getDriveFileMetadata(accessToken, existingFileId);
    if (byId) return byId;
  }
  return await findDriveFileByName(accessToken, filename);
}

export async function syncExcelToGoogleDrive(params: {
  accessToken: string;
  filename: string;
  blob: Blob;
  existingFileId?: string;
}): Promise<DriveFileResult & {folder?: DriveFolderResult}> {
  const {accessToken, filename, blob, existingFileId} = params;

  if (existingFileId) {
    const updated = await updateDriveExcelFile(accessToken, existingFileId, blob);
    if (updated) {
      if (updated.ownedByMe) {
        const folder = await findOrCreateFarmFolder(accessToken);
        await moveOwnedFileIntoFolderIfInRoot(
          accessToken,
          updated as DriveFileResult & {parents?: string[]},
          folder.id
        );
        return {...updated, folder};
      }
      return updated;
    }
  }

  const found = await findDriveFileByName(accessToken, filename);
  if (found) {
    const updated = await updateDriveExcelFile(accessToken, found.id, blob);
    if (updated) {
      if (updated.ownedByMe) {
        const folder = await findOrCreateFarmFolder(accessToken);
        await moveOwnedFileIntoFolderIfInRoot(
          accessToken,
          updated as DriveFileResult & {parents?: string[]},
          folder.id
        );
        return {...updated, folder};
      }
      return updated;
    }
  }

  const folder = await findOrCreateFarmFolder(accessToken);
  const created = await createDriveExcelFile(
    accessToken,
    filename,
    blob,
    folder.id
  );
  return {...created, folder};
}

export async function listDrivePermissions(
  accessToken: string,
  fileId: string
): Promise<DrivePermission[]> {
  const res = await fetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(
      fileId
    )}/permissions?supportsAllDrives=true&fields=permissions(id,type,role,emailAddress,displayName)`,
    {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    }
  );

  if (!res.ok) {
    const msg = await parseDriveError(res);
    throw new Error(msg);
  }

  const data = (await res.json()) as {permissions?: DrivePermission[]};
  return data.permissions || [];
}

export async function grantWorkerEditPermission(
  accessToken: string,
  fileId: string,
  workerEmail: string
): Promise<DrivePermission> {
  const res = await fetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(
      fileId
    )}/permissions?supportsAllDrives=true&sendNotificationEmail=true`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        type: 'user',
        role: 'writer',
        emailAddress: workerEmail.trim(),
      }),
    }
  );

  if (!res.ok) {
    const msg = await parseDriveError(res);
    throw new Error(msg);
  }

  return (await res.json()) as DrivePermission;
}

export async function enableLinkEditPermission(
  accessToken: string,
  fileId: string
): Promise<DrivePermission> {
  const res = await fetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(
      fileId
    )}/permissions?supportsAllDrives=true`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        type: 'anyone',
        role: 'writer',
      }),
    }
  );

  if (!res.ok) {
    const msg = await parseDriveError(res);
    throw new Error(msg);
  }

  return (await res.json()) as DrivePermission;
}

export async function revokeDrivePermission(
  accessToken: string,
  fileId: string,
  permissionId: string
): Promise<void> {
  const res = await fetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(
      fileId
    )}/permissions/${encodeURIComponent(permissionId)}?supportsAllDrives=true`,
    {
      method: 'DELETE',
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    }
  );

  if (!res.ok && res.status !== 404) {
    const msg = await parseDriveError(res);
    throw new Error(msg);
  }
}
