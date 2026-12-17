import type {
  CalfRecord,
  CowRecord,
  ExpenseCategory,
  ExpenseRecord,
  IncomeCategory,
  IncomeRecord,
  InvestmentAdjustmentType,
  InvestmentCategory,
  InvestmentRecord,
  LocalCalfChange,
  LocalCowChange,
  LocalExpenseChange,
  LocalIncomeChange,
  LocalInvestmentChange,
  LocalMilkChange,
  MilkRecord,
} from '../types';
import {EXPENSE_CATEGORIES, INCOME_CATEGORIES} from '../types';
import {createRecordId, OWNER_ACCESS_CODE} from './storage';

export const APPS_SCRIPT_TEMPLATE = `// Código para Google Apps Script — Finca El Retiro
// Pegar en https://script.google.com y publicar como Aplicación web:
// "Ejecutar como: Yo" y "Quién tiene acceso: Cualquier persona"

var FOLDER_NAME = 'Finca El Retiro';
var MILK_SHEET_NAME = 'Finca_El_Retiro_Leche';
var COWS_SHEET_NAME = 'Finca_El_Retiro_Vacas';
var CALVES_SHEET_NAME = 'Finca_El_Retiro_Crias';
var EXPENSES_SHEET_NAME = 'Finca_El_Retiro_Gastos';
var INCOMES_SHEET_NAME = 'Finca_El_Retiro_Ingresos';
var INVESTMENTS_SHEET_NAME = 'Finca_El_Retiro_Inversiones';
var OWNER_CODE = '${OWNER_ACCESS_CODE}';

function normalizeText(value) {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\\u0300-\\u036f]/g, '')
    .trim()
    .replace(/\\s+/g, ' ')
    .toLowerCase();
}

function formatDateCell(val) {
  if (!val) return '';
  if (Object.prototype.toString.call(val) === '[object Date]' && !isNaN(val.getTime())) {
    return Utilities.formatDate(val, Session.getScriptTimeZone(), 'yyyy-MM-dd');
  }
  var str = String(val).trim();
  if (/^\\d{4}-\\d{2}-\\d{2}$/.test(str)) return str;
  return str;
}

function getOrCreateFolder() {
  var folders = DriveApp.getFoldersByName(FOLDER_NAME);
  if (folders.hasNext()) return folders.next();
  return DriveApp.createFolder(FOLDER_NAME);
}

function getOrCreateSheet(folder, name, headers) {
  var files = folder.getFilesByName(name);
  var ss;
  if (files.hasNext()) {
    ss = SpreadsheetApp.openById(files.next().getId());
  } else {
    ss = SpreadsheetApp.create(name);
    var file = DriveApp.getFileById(ss.getId());
    folder.addFile(file);
    try {
      DriveApp.getRootFolder().removeFile(file);
    } catch (err) {}
  }
  var sheet = ss.getSheets()[0];
  if (sheet.getLastRow() === 0) {
    sheet.appendRow(headers);
    sheet.getRange(1, 1, 1, headers.length).setFontWeight('bold');
  }
  return { ss: ss, sheet: sheet };
}

function jsonOut(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

function doGet() {
  return jsonOut({ ok: true, message: 'Servicio directo de Finca El Retiro activo.' });
}

function doPost(e) {
  try {
    var payload = JSON.parse(e.postData.contents || '{}');
    var action = payload.action;
    var isOwner = String(payload.ownerCode || '') === OWNER_CODE;
    var folder = getOrCreateFolder();

    if (action === 'ping') {
      var milkInfo = getOrCreateSheet(folder, MILK_SHEET_NAME, ['Fecha', 'Litros de Leche']);
      var cowsInfo = getOrCreateSheet(folder, COWS_SHEET_NAME, ['Nombre de la Vaca', 'Última Fecha de Parto']);
      var calvesInfo = getOrCreateSheet(folder, CALVES_SHEET_NAME, ['Nombre de la Cría', 'Fecha de Nacimiento', 'Madre']);
      var expInfo = getOrCreateSheet(folder, EXPENSES_SHEET_NAME, ['Fecha', 'Gasto', 'Valor ($)']);
      var incInfo = getOrCreateSheet(folder, INCOMES_SHEET_NAME, ['Fecha', 'Ingreso', 'Valor ($)']);
      var invInfo = getOrCreateSheet(folder, INVESTMENTS_SHEET_NAME, ['Fecha', 'Categoría', 'Detalle', 'Valor Compra ($)', 'Tipo Ajuste', 'Ajuste Mensual ($)']);
      return jsonOut({
        ok: true,
        folderUrl: folder.getUrl(),
        milkUrl: milkInfo.ss.getUrl(),
        cowsUrl: cowsInfo.ss.getUrl(),
        calvesUrl: calvesInfo.ss.getUrl(),
        expensesUrl: expInfo.ss.getUrl(),
        incomesUrl: incInfo.ss.getUrl(),
        investmentsUrl: invInfo.ss.getUrl()
      });
    }

    if (action === 'sync_milk') {
      var milkRes = getOrCreateSheet(folder, MILK_SHEET_NAME, ['Fecha', 'Litros de Leche']);
      var mSheet = milkRes.sheet;
      var changes = payload.changes || [];
      for (var i = 0; i < changes.length; i++) {
        var c = changes[i];
        if (c.action === 'delete') {
          if (!isOwner) continue;
          var mRows = mSheet.getDataRange().getValues();
          for (var r = 1; r < mRows.length; r++) {
            if (formatDateCell(mRows[r][0]) === c.date && Math.abs(Number(mRows[r][1]) - Number(c.liters)) < 0.001) {
              mSheet.deleteRow(r + 1);
              break;
            }
          }
        } else {
          var nextRow = mSheet.getLastRow() + 1;
          mSheet.getRange(nextRow, 1).setNumberFormat('@').setValue(String(c.date || ''));
          mSheet.getRange(nextRow, 2).setValue(Number(c.liters || 0));
        }
      }
      return jsonOut({ ok: true, fileUrl: milkRes.ss.getUrl(), folderUrl: folder.getUrl() });
    }

    if (action === 'sync_cows') {
      var cowsRes = getOrCreateSheet(folder, COWS_SHEET_NAME, ['Nombre de la Vaca', 'Última Fecha de Parto']);
      var cSheet = cowsRes.sheet;
      var cChanges = payload.changes || [];
      var skippedDuplicates = [];
      for (var j = 0; j < cChanges.length; j++) {
        var ch = cChanges[j];
        var cRows = cSheet.getDataRange().getValues();
        if (ch.action === 'delete') {
          if (!isOwner) continue;
          var delNorm = normalizeText(ch.name);
          for (var dr = cRows.length - 1; dr >= 1; dr--) {
            if (normalizeText(cRows[dr][0]) === delNorm) {
              cSheet.deleteRow(dr + 1);
            }
          }
          continue;
        }
        var newNorm = normalizeText(ch.name);
        if (ch.previousName) {
          var prevNorm = normalizeText(ch.previousName);
          var conflictName = null;
          var editRow = -1;
          for (var er = 1; er < cRows.length; er++) {
            var rowNorm = normalizeText(cRows[er][0]);
            if (rowNorm === newNorm && rowNorm !== prevNorm) conflictName = String(cRows[er][0]);
            if (rowNorm === prevNorm) editRow = er + 1;
          }
          if (conflictName) {
            skippedDuplicates.push(conflictName);
            continue;
          }
          if (editRow !== -1) {
            cSheet.getRange(editRow, 1).setValue(String(ch.name || ''));
            cSheet.getRange(editRow, 2).setNumberFormat('@').setValue(String(ch.lastCalvingDate || ''));
          } else {
            var addIdx = cSheet.getLastRow() + 1;
            cSheet.getRange(addIdx, 1).setValue(String(ch.name || ''));
            cSheet.getRange(addIdx, 2).setNumberFormat('@').setValue(String(ch.lastCalvingDate || ''));
          }
        } else {
          var dupName = null;
          for (var sr = 1; sr < cRows.length; sr++) {
            if (normalizeText(cRows[sr][0]) === newNorm) {
              dupName = String(cRows[sr][0]);
              break;
            }
          }
          if (dupName) {
            skippedDuplicates.push(dupName);
            continue;
          }
          var newIdx = cSheet.getLastRow() + 1;
          cSheet.getRange(newIdx, 1).setValue(String(ch.name || ''));
          cSheet.getRange(newIdx, 2).setNumberFormat('@').setValue(String(ch.lastCalvingDate || ''));
        }
      }
      return jsonOut({ ok: true, skippedDuplicates: skippedDuplicates, fileUrl: cowsRes.ss.getUrl(), folderUrl: folder.getUrl() });
    }

    if (action === 'sync_calves') {
      var calvesRes = getOrCreateSheet(folder, CALVES_SHEET_NAME, ['Nombre de la Cría', 'Fecha de Nacimiento', 'Madre']);
      var kSheet = calvesRes.sheet;
      var kChanges = payload.changes || [];
      var skippedCalfDuplicates = [];
      for (var kc = 0; kc < kChanges.length; kc++) {
        var kch = kChanges[kc];
        var kRows = kSheet.getDataRange().getValues();
        if (kch.action === 'delete') {
          if (!isOwner) continue;
          var kDelNorm = normalizeText(kch.name);
          for (var kdr = kRows.length - 1; kdr >= 1; kdr--) {
            if (normalizeText(kRows[kdr][0]) === kDelNorm) {
              kSheet.deleteRow(kdr + 1);
            }
          }
          continue;
        }
        var kNewNorm = normalizeText(kch.name);
        if (kch.previousName) {
          var kPrevNorm = normalizeText(kch.previousName);
          var kConflict = null;
          var kEditRow = -1;
          for (var ker = 1; ker < kRows.length; ker++) {
            var kRowNorm = normalizeText(kRows[ker][0]);
            if (kRowNorm === kNewNorm && kRowNorm !== kPrevNorm) kConflict = String(kRows[ker][0]);
            if (kRowNorm === kPrevNorm) kEditRow = ker + 1;
          }
          if (kConflict) {
            skippedCalfDuplicates.push(kConflict);
            continue;
          }
          if (kEditRow !== -1) {
            kSheet.getRange(kEditRow, 1).setValue(String(kch.name || ''));
            kSheet.getRange(kEditRow, 2).setNumberFormat('@').setValue(String(kch.birthDate || ''));
            kSheet.getRange(kEditRow, 3).setValue(String(kch.motherName || ''));
          } else {
            var kAddIdx = kSheet.getLastRow() + 1;
            kSheet.getRange(kAddIdx, 1).setValue(String(kch.name || ''));
            kSheet.getRange(kAddIdx, 2).setNumberFormat('@').setValue(String(kch.birthDate || ''));
            kSheet.getRange(kAddIdx, 3).setValue(String(kch.motherName || ''));
          }
        } else {
          var kDup = null;
          for (var ksr = 1; ksr < kRows.length; ksr++) {
            if (normalizeText(kRows[ksr][0]) === kNewNorm) {
              kDup = String(kRows[ksr][0]);
              break;
            }
          }
          if (kDup) {
            skippedCalfDuplicates.push(kDup);
            continue;
          }
          var kNewIdx = kSheet.getLastRow() + 1;
          kSheet.getRange(kNewIdx, 1).setValue(String(kch.name || ''));
          kSheet.getRange(kNewIdx, 2).setNumberFormat('@').setValue(String(kch.birthDate || ''));
          kSheet.getRange(kNewIdx, 3).setValue(String(kch.motherName || ''));
        }
      }
      return jsonOut({ ok: true, skippedDuplicates: skippedCalfDuplicates, fileUrl: calvesRes.ss.getUrl(), folderUrl: folder.getUrl() });
    }

    if (!isOwner) {
      return jsonOut({ ok: false, error: 'Se requiere clave de propietario para esta operación.' });
    }

    if (action === 'sync_expenses') {
      var expRes = getOrCreateSheet(folder, EXPENSES_SHEET_NAME, ['Fecha', 'Gasto', 'Valor ($)']);
      var eSheet = expRes.sheet;
      var eChanges = payload.changes || [];
      for (var k = 0; k < eChanges.length; k++) {
        var ec = eChanges[k];
        if (ec.action === 'delete') {
          var eRows = eSheet.getDataRange().getValues();
          for (var xr = 1; xr < eRows.length; xr++) {
            if (
              formatDateCell(eRows[xr][0]) === ec.date &&
              String(eRows[xr][1]).toLowerCase() === String(ec.concept).toLowerCase() &&
              Math.abs(Number(eRows[xr][2]) - Number(ec.amount)) < 0.01
            ) {
              eSheet.deleteRow(xr + 1);
              break;
            }
          }
        } else {
          var eNext = eSheet.getLastRow() + 1;
          eSheet.getRange(eNext, 1).setNumberFormat('@').setValue(String(ec.date || ''));
          eSheet.getRange(eNext, 2).setValue(String(ec.concept || ''));
          eSheet.getRange(eNext, 3).setValue(Number(ec.amount || 0));
        }
      }
      return jsonOut({ ok: true, fileUrl: expRes.ss.getUrl(), folderUrl: folder.getUrl() });
    }

    if (action === 'sync_incomes') {
      var incRes = getOrCreateSheet(folder, INCOMES_SHEET_NAME, ['Fecha', 'Ingreso', 'Valor ($)']);
      var iSheet = incRes.sheet;
      var iChanges = payload.changes || [];
      for (var ii = 0; ii < iChanges.length; ii++) {
        var ic = iChanges[ii];
        if (ic.action === 'delete') {
          var iRows = iSheet.getDataRange().getValues();
          for (var ir = 1; ir < iRows.length; ir++) {
            if (
              formatDateCell(iRows[ir][0]) === ic.date &&
              String(iRows[ir][1]).toLowerCase() === String(ic.concept).toLowerCase() &&
              Math.abs(Number(iRows[ir][2]) - Number(ic.amount)) < 0.01
            ) {
              iSheet.deleteRow(ir + 1);
              break;
            }
          }
        } else {
          var iNext = iSheet.getLastRow() + 1;
          iSheet.getRange(iNext, 1).setNumberFormat('@').setValue(String(ic.date || ''));
          iSheet.getRange(iNext, 2).setValue(String(ic.concept || ''));
          iSheet.getRange(iNext, 3).setValue(Number(ic.amount || 0));
        }
      }
      return jsonOut({ ok: true, fileUrl: incRes.ss.getUrl(), folderUrl: folder.getUrl() });
    }

    if (action === 'sync_investments') {
      var invRes = getOrCreateSheet(folder, INVESTMENTS_SHEET_NAME, ['Fecha', 'Categoría', 'Detalle', 'Valor Compra ($)', 'Tipo Ajuste', 'Ajuste Mensual ($)']);
      var invSheet = invRes.sheet;
      var invChanges = payload.changes || [];
      for (var iv = 0; iv < invChanges.length; iv++) {
        var ivc = invChanges[iv];
        if (ivc.action === 'delete') {
          var invRows = invSheet.getDataRange().getValues();
          for (var ivr = 1; ivr < invRows.length; ivr++) {
            if (
              formatDateCell(invRows[ivr][0]) === ivc.date &&
              String(invRows[ivr][2]).toLowerCase() === String(ivc.concept).toLowerCase() &&
              Math.abs(Number(invRows[ivr][3]) - Number(ivc.purchaseAmount)) < 0.01
            ) {
              invSheet.deleteRow(ivr + 1);
              break;
            }
          }
        } else {
          var invNext = invSheet.getLastRow() + 1;
          invSheet.getRange(invNext, 1).setNumberFormat('@').setValue(String(ivc.date || ''));
          invSheet.getRange(invNext, 2).setValue(String(ivc.category || ''));
          invSheet.getRange(invNext, 3).setValue(String(ivc.concept || ''));
          invSheet.getRange(invNext, 4).setValue(Number(ivc.purchaseAmount || 0));
          invSheet.getRange(invNext, 5).setValue(ivc.adjustmentType === 'appreciation' ? 'Apreciación' : 'Depreciación');
          invSheet.getRange(invNext, 6).setValue(Number(ivc.monthlyAdjustment || 0));
        }
      }
      return jsonOut({ ok: true, fileUrl: invRes.ss.getUrl(), folderUrl: folder.getUrl() });
    }

    if (action === 'read_milk') {
      var rm = getOrCreateSheet(folder, MILK_SHEET_NAME, ['Fecha', 'Litros de Leche']);
      var rmVals = rm.sheet.getDataRange().getValues();
      var milkList = [];
      for (var mi = 1; mi < rmVals.length; mi++) {
        var md = formatDateCell(rmVals[mi][0]);
        var ml = Number(rmVals[mi][1]);
        if (md && !isNaN(ml) && ml > 0) milkList.push({ date: md, liters: ml });
      }
      return jsonOut({ ok: true, records: milkList, fileUrl: rm.ss.getUrl(), folderUrl: folder.getUrl() });
    }

    if (action === 'read_cows') {
      var rc = getOrCreateSheet(folder, COWS_SHEET_NAME, ['Nombre de la Vaca', 'Última Fecha de Parto']);
      var rcVals = rc.sheet.getDataRange().getValues();
      var cowsList = [];
      for (var ci = 1; ci < rcVals.length; ci++) {
        var cn = String(rcVals[ci][0] || '').trim();
        var cd = formatDateCell(rcVals[ci][1]);
        if (cn) cowsList.push({ name: cn, lastCalvingDate: cd });
      }
      return jsonOut({ ok: true, records: cowsList, fileUrl: rc.ss.getUrl(), folderUrl: folder.getUrl() });
    }

    if (action === 'read_calves') {
      var rk = getOrCreateSheet(folder, CALVES_SHEET_NAME, ['Nombre de la Cría', 'Fecha de Nacimiento', 'Madre']);
      var rkVals = rk.sheet.getDataRange().getValues();
      var calvesList = [];
      for (var ki = 1; ki < rkVals.length; ki++) {
        var kn = String(rkVals[ki][0] || '').trim();
        var kd = formatDateCell(rkVals[ki][1]);
        var km = String(rkVals[ki][2] || '').trim();
        if (kn && kd) calvesList.push({ name: kn, birthDate: kd, motherName: km });
      }
      return jsonOut({ ok: true, records: calvesList, fileUrl: rk.ss.getUrl(), folderUrl: folder.getUrl() });
    }

    if (action === 'read_expenses') {
      var re = getOrCreateSheet(folder, EXPENSES_SHEET_NAME, ['Fecha', 'Gasto', 'Valor ($)']);
      var reVals = re.sheet.getDataRange().getValues();
      var expList = [];
      for (var ei = 1; ei < reVals.length; ei++) {
        var ed = formatDateCell(reVals[ei][0]);
        var econ = String(reVals[ei][1] || '').trim();
        var eamt = Number(reVals[ei][2]);
        if (ed && econ && !isNaN(eamt) && eamt > 0) {
          expList.push({ date: ed, concept: econ, amount: eamt });
        }
      }
      return jsonOut({ ok: true, records: expList, fileUrl: re.ss.getUrl(), folderUrl: folder.getUrl() });
    }

    if (action === 'read_incomes') {
      var ri = getOrCreateSheet(folder, INCOMES_SHEET_NAME, ['Fecha', 'Ingreso', 'Valor ($)']);
      var riVals = ri.sheet.getDataRange().getValues();
      var incList = [];
      for (var iri = 1; iri < riVals.length; iri++) {
        var idt = formatDateCell(riVals[iri][0]);
        var icon = String(riVals[iri][1] || '').trim();
        var iamt = Number(riVals[iri][2]);
        if (idt && icon && !isNaN(iamt) && iamt > 0) {
          incList.push({ date: idt, concept: icon, amount: iamt });
        }
      }
      return jsonOut({ ok: true, records: incList, fileUrl: ri.ss.getUrl(), folderUrl: folder.getUrl() });
    }

    if (action === 'read_investments') {
      var rinv = getOrCreateSheet(folder, INVESTMENTS_SHEET_NAME, ['Fecha', 'Categoría', 'Detalle', 'Valor Compra ($)', 'Tipo Ajuste', 'Ajuste Mensual ($)']);
      var rinvVals = rinv.sheet.getDataRange().getValues();
      var invList = [];
      for (var rivi = 1; rivi < rinvVals.length; rivi++) {
        var ivDate = formatDateCell(rinvVals[rivi][0]);
        var ivCat = String(rinvVals[rivi][1] || '').trim();
        var ivConcept = String(rinvVals[rivi][2] || '').trim();
        var ivPurchase = Number(rinvVals[rivi][3]);
        var ivAdjType = String(rinvVals[rivi][4] || '').trim();
        var ivMonthly = Number(rinvVals[rivi][5]);
        if (ivDate && ivConcept && !isNaN(ivPurchase) && ivPurchase > 0) {
          invList.push({
            date: ivDate,
            category: ivCat,
            concept: ivConcept,
            purchaseAmount: ivPurchase,
            adjustmentType: ivAdjType,
            monthlyAdjustment: isNaN(ivMonthly) || ivMonthly < 0 ? 0 : ivMonthly
          });
        }
      }
      return jsonOut({ ok: true, records: invList, fileUrl: rinv.ss.getUrl(), folderUrl: folder.getUrl() });
    }

    if (action === 'delete_milk') {
      var dm = getOrCreateSheet(folder, MILK_SHEET_NAME, ['Fecha', 'Litros de Leche']);
      var dmVals = dm.sheet.getDataRange().getValues();
      for (var dmi = 1; dmi < dmVals.length; dmi++) {
        if (formatDateCell(dmVals[dmi][0]) === payload.date && Math.abs(Number(dmVals[dmi][1]) - Number(payload.liters)) < 0.001) {
          dm.sheet.deleteRow(dmi + 1);
          break;
        }
      }
      return jsonOut({ ok: true });
    }

    if (action === 'delete_cow') {
      var dc = getOrCreateSheet(folder, COWS_SHEET_NAME, ['Nombre de la Vaca', 'Última Fecha de Parto']);
      var dcVals = dc.sheet.getDataRange().getValues();
      var targetCow = normalizeText(payload.name);
      for (var dci = dcVals.length - 1; dci >= 1; dci--) {
        if (normalizeText(dcVals[dci][0]) === targetCow) {
          dc.sheet.deleteRow(dci + 1);
        }
      }
      return jsonOut({ ok: true });
    }

    if (action === 'delete_calf') {
      var dk = getOrCreateSheet(folder, CALVES_SHEET_NAME, ['Nombre de la Cría', 'Fecha de Nacimiento', 'Madre']);
      var dkVals = dk.sheet.getDataRange().getValues();
      var targetCalf = normalizeText(payload.name);
      for (var dki = dkVals.length - 1; dki >= 1; dki--) {
        if (normalizeText(dkVals[dki][0]) === targetCalf) {
          dk.sheet.deleteRow(dki + 1);
        }
      }
      return jsonOut({ ok: true });
    }

    if (action === 'delete_expense') {
      var de = getOrCreateSheet(folder, EXPENSES_SHEET_NAME, ['Fecha', 'Gasto', 'Valor ($)']);
      var deVals = de.sheet.getDataRange().getValues();
      for (var dei = 1; dei < deVals.length; dei++) {
        if (
          formatDateCell(deVals[dei][0]) === payload.date &&
          String(deVals[dei][1]).toLowerCase() === String(payload.concept).toLowerCase() &&
          Math.abs(Number(deVals[dei][2]) - Number(payload.amount)) < 0.01
        ) {
          de.sheet.deleteRow(dei + 1);
          break;
        }
      }
      return jsonOut({ ok: true });
    }

    if (action === 'delete_income') {
      var di = getOrCreateSheet(folder, INCOMES_SHEET_NAME, ['Fecha', 'Ingreso', 'Valor ($)']);
      var diVals = di.sheet.getDataRange().getValues();
      for (var dii = 1; dii < diVals.length; dii++) {
        if (
          formatDateCell(diVals[dii][0]) === payload.date &&
          String(diVals[dii][1]).toLowerCase() === String(payload.concept).toLowerCase() &&
          Math.abs(Number(diVals[dii][2]) - Number(payload.amount)) < 0.01
        ) {
          di.sheet.deleteRow(dii + 1);
          break;
        }
      }
      return jsonOut({ ok: true });
    }

    if (action === 'delete_investment') {
      var dinv = getOrCreateSheet(folder, INVESTMENTS_SHEET_NAME, ['Fecha', 'Categoría', 'Detalle', 'Valor Compra ($)', 'Tipo Ajuste', 'Ajuste Mensual ($)']);
      var dinvVals = dinv.sheet.getDataRange().getValues();
      for (var dinvi = 1; dinvi < dinvVals.length; dinvi++) {
        if (
          formatDateCell(dinvVals[dinvi][0]) === payload.date &&
          String(dinvVals[dinvi][2]).toLowerCase() === String(payload.concept).toLowerCase() &&
          Math.abs(Number(dinvVals[dinvi][3]) - Number(payload.purchaseAmount)) < 0.01
        ) {
          dinv.sheet.deleteRow(dinvi + 1);
          break;
        }
      }
      return jsonOut({ ok: true });
    }

    return jsonOut({ ok: false, error: 'Acción no reconocida' });
  } catch (err) {
    return jsonOut({ ok: false, error: String(err && err.message ? err.message : err) });
  }
}`;

export function isValidAppsScriptUrl(url: string): boolean {
  const trimmed = url.trim();
  return /^https:\/\/script\.google\.com\/macros\/s\/[a-zA-Z0-9_-]+\/exec/.test(
    trimmed
  );
}

async function postToAppsScript<T extends {ok?: boolean; error?: string}>(
  bridgeUrl: string,
  payload: Record<string, unknown>
): Promise<T> {
  const res = await fetch(bridgeUrl.trim(), {
    method: 'POST',
    headers: {
      'Content-Type': 'text/plain;charset=utf-8',
    },
    body: JSON.stringify(payload),
  });

  if (!res.ok) {
    throw new Error(
      `El enlace directo de Google Drive respondió con error (${res.status}). Verifica que esté implementado como "Cualquier persona".`
    );
  }

  let data: T;
  try {
    data = (await res.json()) as T;
  } catch {
    throw new Error(
      'El enlace de Google Apps Script no devolvió una respuesta válida. Asegúrate de que el permiso sea "Cualquier persona".'
    );
  }

  if (data.ok === false) {
    if (data.error === 'Acción no reconocida') {
      throw new Error(
        'Tu enlace directo de Google Apps Script aún tiene una versión anterior. Copia el código nuevo en la pestaña Google Drive y actualiza tu implementación en Apps Script (Nueva versión).'
      );
    }
    throw new Error(data.error || 'Error al actualizar Drive mediante el enlace directo.');
  }
  return data;
}

export async function pingBridge(bridgeUrl: string) {
  return await postToAppsScript<{
    ok: boolean;
    folderUrl?: string;
    milkUrl?: string;
    cowsUrl?: string;
    calvesUrl?: string;
    expensesUrl?: string;
    incomesUrl?: string;
    investmentsUrl?: string;
  }>(bridgeUrl, {action: 'ping'});
}

export async function syncMilkViaBridge(
  bridgeUrl: string,
  changes: LocalMilkChange[],
  isOwner: boolean
) {
  return await postToAppsScript<{
    ok: boolean;
    fileUrl?: string;
    folderUrl?: string;
  }>(bridgeUrl, {
    action: 'sync_milk',
    changes,
    ...(isOwner ? {ownerCode: OWNER_ACCESS_CODE} : {}),
  });
}

export async function syncCowsViaBridge(
  bridgeUrl: string,
  changes: LocalCowChange[],
  isOwner: boolean
) {
  return await postToAppsScript<{
    ok: boolean;
    skippedDuplicates?: string[];
    fileUrl?: string;
    folderUrl?: string;
  }>(bridgeUrl, {
    action: 'sync_cows',
    changes,
    ...(isOwner ? {ownerCode: OWNER_ACCESS_CODE} : {}),
  });
}

export async function syncCalvesViaBridge(
  bridgeUrl: string,
  changes: LocalCalfChange[],
  isOwner: boolean
) {
  return await postToAppsScript<{
    ok: boolean;
    skippedDuplicates?: string[];
    fileUrl?: string;
    folderUrl?: string;
  }>(bridgeUrl, {
    action: 'sync_calves',
    changes,
    ...(isOwner ? {ownerCode: OWNER_ACCESS_CODE} : {}),
  });
}

export async function syncExpensesViaBridge(
  bridgeUrl: string,
  changes: LocalExpenseChange[]
) {
  return await postToAppsScript<{
    ok: boolean;
    fileUrl?: string;
    folderUrl?: string;
  }>(bridgeUrl, {
    action: 'sync_expenses',
    changes,
    ownerCode: OWNER_ACCESS_CODE,
  });
}

export async function syncIncomesViaBridge(
  bridgeUrl: string,
  changes: LocalIncomeChange[]
) {
  return await postToAppsScript<{
    ok: boolean;
    fileUrl?: string;
    folderUrl?: string;
  }>(bridgeUrl, {
    action: 'sync_incomes',
    changes,
    ownerCode: OWNER_ACCESS_CODE,
  });
}

export async function syncInvestmentsViaBridge(
  bridgeUrl: string,
  changes: LocalInvestmentChange[]
) {
  return await postToAppsScript<{
    ok: boolean;
    fileUrl?: string;
    folderUrl?: string;
  }>(bridgeUrl, {
    action: 'sync_investments',
    changes,
    ownerCode: OWNER_ACCESS_CODE,
  });
}

export async function readMilkViaBridge(bridgeUrl: string): Promise<{
  records: MilkRecord[];
  fileUrl?: string;
  folderUrl?: string;
}> {
  const res = await postToAppsScript<{
    ok: boolean;
    records: Array<{date: string; liters: number}>;
    fileUrl?: string;
    folderUrl?: string;
  }>(bridgeUrl, {
    action: 'read_milk',
    ownerCode: OWNER_ACCESS_CODE,
  });
  const now = new Date().toISOString();
  return {
    fileUrl: res.fileUrl,
    folderUrl: res.folderUrl,
    records: (res.records || []).map((r) => ({
      id: createRecordId(),
      date: r.date,
      liters: r.liters,
      usesCurrentDate: false,
      createdAt: now,
      updatedAt: now,
    })),
  };
}

export async function readCowsViaBridge(bridgeUrl: string): Promise<{
  records: CowRecord[];
  fileUrl?: string;
  folderUrl?: string;
}> {
  const res = await postToAppsScript<{
    ok: boolean;
    records: Array<{name: string; lastCalvingDate: string}>;
    fileUrl?: string;
    folderUrl?: string;
  }>(bridgeUrl, {
    action: 'read_cows',
    ownerCode: OWNER_ACCESS_CODE,
  });
  const now = new Date().toISOString();
  return {
    fileUrl: res.fileUrl,
    folderUrl: res.folderUrl,
    records: (res.records || []).map((r) => ({
      id: createRecordId(),
      name: r.name,
      lastCalvingDate: r.lastCalvingDate || '',
      createdAt: now,
      updatedAt: now,
    })),
  };
}

export async function readCalvesViaBridge(bridgeUrl: string): Promise<{
  records: CalfRecord[];
  fileUrl?: string;
  folderUrl?: string;
}> {
  const res = await postToAppsScript<{
    ok: boolean;
    records: Array<{name: string; birthDate: string; motherName?: string}>;
    fileUrl?: string;
    folderUrl?: string;
  }>(bridgeUrl, {
    action: 'read_calves',
    ownerCode: OWNER_ACCESS_CODE,
  });
  const now = new Date().toISOString();
  return {
    fileUrl: res.fileUrl,
    folderUrl: res.folderUrl,
    records: (res.records || []).map((r) => ({
      id: createRecordId(),
      name: r.name,
      birthDate: r.birthDate,
      motherName: r.motherName || undefined,
      createdAt: now,
      updatedAt: now,
    })),
  };
}

export async function readExpensesViaBridge(bridgeUrl: string): Promise<{
  records: ExpenseRecord[];
  fileUrl?: string;
  folderUrl?: string;
}> {
  const res = await postToAppsScript<{
    ok: boolean;
    records: Array<{date: string; concept: string; amount: number}>;
    fileUrl?: string;
    folderUrl?: string;
  }>(bridgeUrl, {
    action: 'read_expenses',
    ownerCode: OWNER_ACCESS_CODE,
  });
  const now = new Date().toISOString();
  return {
    fileUrl: res.fileUrl,
    folderUrl: res.folderUrl,
    records: (res.records || []).map((r) => {
      const matched = EXPENSE_CATEGORIES.find(
        (cat) => cat !== 'Otra' && cat.toLowerCase() === r.concept.toLowerCase()
      );
      const category: ExpenseCategory = matched || 'Otra';
      return {
        id: createRecordId(),
        date: r.date,
        category,
        customName: matched ? undefined : r.concept,
        concept: r.concept,
        amount: r.amount,
        createdAt: now,
        updatedAt: now,
      };
    }),
  };
}

export async function readIncomesViaBridge(bridgeUrl: string): Promise<{
  records: IncomeRecord[];
  fileUrl?: string;
  folderUrl?: string;
}> {
  const res = await postToAppsScript<{
    ok: boolean;
    records: Array<{date: string; concept: string; amount: number}>;
    fileUrl?: string;
    folderUrl?: string;
  }>(bridgeUrl, {
    action: 'read_incomes',
    ownerCode: OWNER_ACCESS_CODE,
  });
  const now = new Date().toISOString();
  return {
    fileUrl: res.fileUrl,
    folderUrl: res.folderUrl,
    records: (res.records || []).map((r) => {
      const matched = INCOME_CATEGORIES.find(
        (cat) => cat !== 'Otro' && cat.toLowerCase() === r.concept.toLowerCase()
      );
      const category: IncomeCategory = matched || 'Otro';
      return {
        id: createRecordId(),
        date: r.date,
        category,
        customName: matched ? undefined : r.concept,
        concept: r.concept,
        amount: r.amount,
        createdAt: now,
        updatedAt: now,
      };
    }),
  };
}

export async function readInvestmentsViaBridge(bridgeUrl: string): Promise<{
  records: InvestmentRecord[];
  fileUrl?: string;
  folderUrl?: string;
}> {
  const res = await postToAppsScript<{
    ok: boolean;
    records: Array<{
      date: string;
      category: string;
      concept: string;
      purchaseAmount: number;
      adjustmentType: string;
      monthlyAdjustment: number;
    }>;
    fileUrl?: string;
    folderUrl?: string;
  }>(bridgeUrl, {
    action: 'read_investments',
    ownerCode: OWNER_ACCESS_CODE,
  });
  const now = new Date().toISOString();
  return {
    fileUrl: res.fileUrl,
    folderUrl: res.folderUrl,
    records: (res.records || []).map((r) => {
      const category: InvestmentCategory = String(r.category || '')
        .toLowerCase()
        .includes('animal')
        ? 'Animales'
        : 'Maquinaria y equipos';
      const adjustmentType: InvestmentAdjustmentType =
        category === 'Animales' &&
        String(r.adjustmentType || '').toLowerCase().includes('apreci')
          ? 'appreciation'
          : 'depreciation';
      return {
        id: createRecordId(),
        date: r.date,
        category,
        concept: r.concept,
        purchaseAmount: r.purchaseAmount,
        adjustmentType,
        monthlyAdjustment: r.monthlyAdjustment || 0,
        createdAt: now,
        updatedAt: now,
      };
    }),
  };
}

export async function deleteMilkViaBridge(
  bridgeUrl: string,
  record: MilkRecord
): Promise<void> {
  await postToAppsScript(bridgeUrl, {
    action: 'delete_milk',
    date: record.date,
    liters: record.liters,
    ownerCode: OWNER_ACCESS_CODE,
  });
}

export async function deleteCowViaBridge(
  bridgeUrl: string,
  cow: CowRecord
): Promise<void> {
  await postToAppsScript(bridgeUrl, {
    action: 'delete_cow',
    name: cow.name,
    ownerCode: OWNER_ACCESS_CODE,
  });
}

export async function deleteCalfViaBridge(
  bridgeUrl: string,
  calf: CalfRecord
): Promise<void> {
  await postToAppsScript(bridgeUrl, {
    action: 'delete_calf',
    name: calf.name,
    ownerCode: OWNER_ACCESS_CODE,
  });
}

export async function deleteExpenseViaBridge(
  bridgeUrl: string,
  record: ExpenseRecord
): Promise<void> {
  await postToAppsScript(bridgeUrl, {
    action: 'delete_expense',
    date: record.date,
    concept: record.concept,
    amount: record.amount,
    ownerCode: OWNER_ACCESS_CODE,
  });
}

export async function deleteIncomeViaBridge(
  bridgeUrl: string,
  record: IncomeRecord
): Promise<void> {
  await postToAppsScript(bridgeUrl, {
    action: 'delete_income',
    date: record.date,
    concept: record.concept,
    amount: record.amount,
    ownerCode: OWNER_ACCESS_CODE,
  });
}

export async function deleteInvestmentViaBridge(
  bridgeUrl: string,
  record: InvestmentRecord
): Promise<void> {
  await postToAppsScript(bridgeUrl, {
    action: 'delete_investment',
    date: record.date,
    concept: record.concept,
    purchaseAmount: record.purchaseAmount,
    ownerCode: OWNER_ACCESS_CODE,
  });
}
