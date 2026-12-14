import type { Prisma } from '@prisma/client';

export const PAGE_ROWS = 500;

type Row = Record<string, unknown>;
type Reader = (tx: Prisma.TransactionClient, companyId: string, cursor?: string) => Promise<Row[]>;
export interface ExportTable {
  name: string;
  columns: readonly string[];
  read: Reader;
  cursorKey: string;
}

function table<const Columns extends readonly string[]>(
  name: string,
  columns: Columns,
  fetch: (tx: Prisma.TransactionClient, id: string, select: Record<Columns[number], true>, cursor?: string) => Promise<Row[]>,
  cursorKey = 'id',
): ExportTable {
  const select = Object.fromEntries(columns.map((column) => [column, true])) as Record<Columns[number], true>;
  return { name, columns, cursorKey, read: (tx, id, cursor) => fetch(tx, id, select, cursor) };
}

// Explicit projections: adding a new model or column to Prisma never makes
// it exportable. Keep storage keys, auth secrets, internal logs, payment
// account numbers and raw PAN out of this registry.
export const EXPORT_TABLES: readonly ExportTable[] = [
  table('company', ['id', 'name', 'slug', 'isActive', 'createdAt', 'updatedAt'], (tx, companyId, select, afterId) =>
    tx.company.findMany({ where: { id: companyId }, select, orderBy: { id: 'asc' }, take: PAGE_ROWS, ...(afterId ? { cursor: { id: afterId }, skip: 1 } : {}) })),
  table('user', ['id', 'companyId', 'email', 'name', 'phone', 'roleId', 'isActive', 'managerId', 'applicantId', 'brokerId', 'createdAt', 'updatedAt'], (tx, companyId, select, afterId) =>
    tx.user.findMany({ where: { companyId }, select, orderBy: { id: 'asc' }, take: PAGE_ROWS, ...(afterId ? { cursor: { id: afterId }, skip: 1 } : {}) })),
  table('role', ['id', 'companyId', 'name', 'slug', 'isSystem', 'isPortal', 'isActive', 'createdAt', 'updatedAt'], (tx, companyId, select, afterId) =>
    tx.role.findMany({ where: { companyId }, select, orderBy: { id: 'asc' }, take: PAGE_ROWS, ...(afterId ? { cursor: { id: afterId }, skip: 1 } : {}) })),
  table('custom-field-definition', ['id', 'companyId', 'entityType', 'key', 'label', 'fieldType', 'options', 'defaultValue', 'isRequired', 'allowsTwelveDigitValues', 'sortOrder', 'isActive', 'createdAt', 'updatedAt'], (tx, companyId, select, afterId) =>
    tx.customFieldDefinition.findMany({ where: { companyId }, select, orderBy: { id: 'asc' }, take: PAGE_ROWS, ...(afterId ? { cursor: { id: afterId }, skip: 1 } : {}) })),
  table('company-config', ['companyId', 'labelOverrides', 'enabledModules', 'currency', 'timezone', 'fyStartMonth', 'dateFormat', 'companyGstin', 'gstStateCode', 'chequeBounceChargePaise', 'commissionAccrualTrigger', 'commissionClawbackPolicy', 'primaryColorHex', 'projectMediaMaxFiles', 'projectMediaMaxBytes', 'presalesCreatorRetainsLead', 'presalesPhoneDedupAutoLink', 'createdAt', 'updatedAt'], (tx, companyId, select, afterId) =>
    tx.companyConfig.findMany({ where: { companyId }, select, orderBy: { companyId: 'asc' }, take: PAGE_ROWS, ...(afterId ? { cursor: { companyId: afterId }, skip: 1 } : {}) }), 'companyId'),
  table('inquiry-source', ['id', 'companyId', 'name', 'isActive', 'sortOrder', 'createdAt', 'updatedAt'], (tx, companyId, select, afterId) =>
    tx.inquirySource.findMany({ where: { companyId }, select, orderBy: { id: 'asc' }, take: PAGE_ROWS, ...(afterId ? { cursor: { id: afterId }, skip: 1 } : {}) })),
  table('inquiry-type', ['id', 'companyId', 'name', 'isActive', 'sortOrder', 'createdAt', 'updatedAt'], (tx, companyId, select, afterId) =>
    tx.inquiryType.findMany({ where: { companyId }, select, orderBy: { id: 'asc' }, take: PAGE_ROWS, ...(afterId ? { cursor: { id: afterId }, skip: 1 } : {}) })),
  table('follow-up-type', ['id', 'companyId', 'name', 'isActive', 'sortOrder', 'createdAt', 'updatedAt'], (tx, companyId, select, afterId) =>
    tx.followUpType.findMany({ where: { companyId }, select, orderBy: { id: 'asc' }, take: PAGE_ROWS, ...(afterId ? { cursor: { id: afterId }, skip: 1 } : {}) })),
  table('communication-type', ['id', 'companyId', 'name', 'isActive', 'sortOrder', 'createdAt', 'updatedAt'], (tx, companyId, select, afterId) =>
    tx.communicationType.findMany({ where: { companyId }, select, orderBy: { id: 'asc' }, take: PAGE_ROWS, ...(afterId ? { cursor: { id: afterId }, skip: 1 } : {}) })),
  table('project-type', ['id', 'companyId', 'name', 'isActive', 'sortOrder', 'createdAt', 'updatedAt'], (tx, companyId, select, afterId) =>
    tx.projectType.findMany({ where: { companyId }, select, orderBy: { id: 'asc' }, take: PAGE_ROWS, ...(afterId ? { cursor: { id: afterId }, skip: 1 } : {}) })),
  table('receipt-type', ['id', 'companyId', 'name', 'isActive', 'sortOrder', 'createdAt', 'updatedAt'], (tx, companyId, select, afterId) =>
    tx.receiptType.findMany({ where: { companyId }, select, orderBy: { id: 'asc' }, take: PAGE_ROWS, ...(afterId ? { cursor: { id: afterId }, skip: 1 } : {}) })),
  table('registration-type', ['id', 'companyId', 'name', 'isActive', 'sortOrder', 'createdAt', 'updatedAt'], (tx, companyId, select, afterId) =>
    tx.registrationType.findMany({ where: { companyId }, select, orderBy: { id: 'asc' }, take: PAGE_ROWS, ...(afterId ? { cursor: { id: afterId }, skip: 1 } : {}) })),
  table('area-location', ['id', 'companyId', 'name', 'city', 'state', 'stateCode', 'pincode', 'isActive', 'sortOrder', 'createdAt', 'updatedAt'], (tx, companyId, select, afterId) =>
    tx.areaLocation.findMany({ where: { companyId }, select, orderBy: { id: 'asc' }, take: PAGE_ROWS, ...(afterId ? { cursor: { id: afterId }, skip: 1 } : {}) })),
  table('document-type', ['id', 'companyId', 'name', 'entityType', 'isActive', 'sortOrder', 'createdAt', 'updatedAt'], (tx, companyId, select, afterId) =>
    tx.documentType.findMany({ where: { companyId }, select, orderBy: { id: 'asc' }, take: PAGE_ROWS, ...(afterId ? { cursor: { id: afterId }, skip: 1 } : {}) })),
  table('letter-template', ['id', 'companyId', 'name', 'subject', 'body', 'entityType', 'isActive', 'sortOrder', 'createdAt', 'updatedAt'], (tx, companyId, select, afterId) =>
    tx.letterTemplate.findMany({ where: { companyId }, select, orderBy: { id: 'asc' }, take: PAGE_ROWS, ...(afterId ? { cursor: { id: afterId }, skip: 1 } : {}) })),
  table('bank', ['id', 'companyId', 'name', 'ifscPrefix', 'isActive', 'sortOrder', 'createdAt', 'updatedAt'], (tx, companyId, select, afterId) =>
    tx.bank.findMany({ where: { companyId }, select, orderBy: { id: 'asc' }, take: PAGE_ROWS, ...(afterId ? { cursor: { id: afterId }, skip: 1 } : {}) })),
  table('charge-type', ['id', 'companyId', 'name', 'hsnSac', 'gstRateId', 'isActive', 'sortOrder', 'createdAt', 'updatedAt'], (tx, companyId, select, afterId) =>
    tx.chargeType.findMany({ where: { companyId }, select, orderBy: { id: 'asc' }, take: PAGE_ROWS, ...(afterId ? { cursor: { id: afterId }, skip: 1 } : {}) })),
  table('gst-rate', ['id', 'companyId', 'rate', 'description', 'effectiveFrom', 'effectiveTo', 'isActive', 'sortOrder', 'createdAt', 'updatedAt'], (tx, companyId, select, afterId) =>
    tx.gstRate.findMany({ where: { companyId }, select, orderBy: { id: 'asc' }, take: PAGE_ROWS, ...(afterId ? { cursor: { id: afterId }, skip: 1 } : {}) })),
  table('tds-rule', ['id', 'companyId', 'section', 'ratePercent', 'thresholdPaise', 'effectiveFrom', 'effectiveTo', 'description', 'isActive', 'sortOrder', 'createdAt', 'updatedAt'], (tx, companyId, select, afterId) =>
    tx.tdsRule.findMany({ where: { companyId }, select, orderBy: { id: 'asc' }, take: PAGE_ROWS, ...(afterId ? { cursor: { id: afterId }, skip: 1 } : {}) })),
  table('interest-rule', ['id', 'companyId', 'name', 'rateType', 'ratePercent', 'frequency', 'isActive', 'sortOrder', 'createdAt', 'updatedAt'], (tx, companyId, select, afterId) =>
    tx.interestRule.findMany({ where: { companyId }, select, orderBy: { id: 'asc' }, take: PAGE_ROWS, ...(afterId ? { cursor: { id: afterId }, skip: 1 } : {}) })),
  table('transfer-fee-rule', ['id', 'companyId', 'name', 'feeType', 'amountPaise', 'percentage', 'isActive', 'sortOrder', 'createdAt', 'updatedAt'], (tx, companyId, select, afterId) =>
    tx.transferFeeRule.findMany({ where: { companyId }, select, orderBy: { id: 'asc' }, take: PAGE_ROWS, ...(afterId ? { cursor: { id: afterId }, skip: 1 } : {}) })),
  table('payment-plan-template', ['id', 'companyId', 'name', 'description', 'isActive', 'sortOrder', 'createdAt', 'updatedAt'], (tx, companyId, select, afterId) =>
    tx.paymentPlanTemplate.findMany({ where: { companyId }, select, orderBy: { id: 'asc' }, take: PAGE_ROWS, ...(afterId ? { cursor: { id: afterId }, skip: 1 } : {}) })),
  table('payment-plan-milestone', ['id', 'companyId', 'templateId', 'seq', 'label', 'percent', 'milestoneType', 'dueOffsetDays', 'graceDaysAfterRaise', 'createdAt', 'updatedAt'], (tx, companyId, select, afterId) =>
    tx.paymentPlanMilestone.findMany({ where: { companyId }, select, orderBy: { id: 'asc' }, take: PAGE_ROWS, ...(afterId ? { cursor: { id: afterId }, skip: 1 } : {}) })),
  table('stage-raise', ['id', 'companyId', 'projectId', 'templateId', 'milestoneSeq', 'label', 'stageCompletedOn', 'raisedById', 'raisedAt'], (tx, companyId, select, afterId) =>
    tx.stageRaise.findMany({ where: { companyId }, select, orderBy: { id: 'asc' }, take: PAGE_ROWS, ...(afterId ? { cursor: { id: afterId }, skip: 1 } : {}) })),
  table('unit-type', ['id', 'companyId', 'name', 'isActive', 'sortOrder', 'createdAt', 'updatedAt'], (tx, companyId, select, afterId) =>
    tx.unitType.findMany({ where: { companyId }, select, orderBy: { id: 'asc' }, take: PAGE_ROWS, ...(afterId ? { cursor: { id: afterId }, skip: 1 } : {}) })),
  table('plc-type', ['id', 'companyId', 'name', 'isActive', 'sortOrder', 'createdAt', 'updatedAt'], (tx, companyId, select, afterId) =>
    tx.plcType.findMany({ where: { companyId }, select, orderBy: { id: 'asc' }, take: PAGE_ROWS, ...(afterId ? { cursor: { id: afterId }, skip: 1 } : {}) })),
  table('project', ['id', 'companyId', 'name', 'code', 'shape', 'landAreaDefaultUnit', 'projectTypeId', 'reraNumber', 'areaLocationId', 'address', 'description', 'startDate', 'expectedEndDate', 'isActive', 'customFields', 'createdAt', 'updatedAt'], (tx, companyId, select, afterId) =>
    tx.project.findMany({ where: { companyId }, select, orderBy: { id: 'asc' }, take: PAGE_ROWS, ...(afterId ? { cursor: { id: afterId }, skip: 1 } : {}) })),
  table('tower', ['id', 'companyId', 'projectId', 'name', 'code', 'totalFloors', 'isActive', 'createdAt', 'updatedAt'], (tx, companyId, select, afterId) =>
    tx.tower.findMany({ where: { companyId }, select, orderBy: { id: 'asc' }, take: PAGE_ROWS, ...(afterId ? { cursor: { id: afterId }, skip: 1 } : {}) })),
  table('floor', ['id', 'companyId', 'towerId', 'name', 'floorNumber', 'isActive', 'createdAt', 'updatedAt'], (tx, companyId, select, afterId) =>
    tx.floor.findMany({ where: { companyId }, select, orderBy: { id: 'asc' }, take: PAGE_ROWS, ...(afterId ? { cursor: { id: afterId }, skip: 1 } : {}) })),
  table('inventory-group', ['id', 'companyId', 'projectId', 'name', 'code', 'kind', 'isActive', 'createdAt', 'updatedAt'], (tx, companyId, select, afterId) =>
    tx.inventoryGroup.findMany({ where: { companyId }, select, orderBy: { id: 'asc' }, take: PAGE_ROWS, ...(afterId ? { cursor: { id: afterId }, skip: 1 } : {}) })),
  table('unit', ['id', 'companyId', 'projectId', 'shape', 'floorId', 'inventoryGroupId', 'unitTypeId', 'number', 'status', 'carpetAreaSqft', 'builtUpAreaSqft', 'superBuiltUpSqft', 'landAreaEntered', 'landAreaEnteredUnit', 'landAreaSqft', 'landRecordRef', 'facing', 'lengthFeet', 'breadthFeet', 'baseRatePaise', 'rateUnit', 'builtUpRatePaise', 'isActive', 'customFields', 'createdAt', 'updatedAt'], (tx, companyId, select, afterId) =>
    tx.unit.findMany({ where: { companyId }, select, orderBy: { id: 'asc' }, take: PAGE_ROWS, ...(afterId ? { cursor: { id: afterId }, skip: 1 } : {}) })),
  table('unit-plc', ['id', 'companyId', 'unitId', 'plcTypeId', 'amountPaise', 'percentage', 'createdAt', 'updatedAt'], (tx, companyId, select, afterId) =>
    tx.unitPlc.findMany({ where: { companyId }, select, orderBy: { id: 'asc' }, take: PAGE_ROWS, ...(afterId ? { cursor: { id: afterId }, skip: 1 } : {}) })),
  table('unit-charge', ['id', 'companyId', 'unitId', 'chargeTypeId', 'amountPaise', 'createdAt', 'updatedAt'], (tx, companyId, select, afterId) =>
    tx.unitCharge.findMany({ where: { companyId }, select, orderBy: { id: 'asc' }, take: PAGE_ROWS, ...(afterId ? { cursor: { id: afterId }, skip: 1 } : {}) })),
  table('unit-rate-revision', ['id', 'companyId', 'unitId', 'ratePaise', 'rateUnit', 'effectiveFrom', 'reason', 'createdById', 'createdAt'], (tx, companyId, select, afterId) =>
    tx.unitRateRevision.findMany({ where: { companyId }, select, orderBy: { id: 'asc' }, take: PAGE_ROWS, ...(afterId ? { cursor: { id: afterId }, skip: 1 } : {}) })),
  table('unit-status-change', ['id', 'companyId', 'unitId', 'fromStatus', 'toStatus', 'reason', 'actorType', 'actorId', 'createdAt'], (tx, companyId, select, afterId) =>
    tx.unitStatusChange.findMany({ where: { companyId }, select, orderBy: { id: 'asc' }, take: PAGE_ROWS, ...(afterId ? { cursor: { id: afterId }, skip: 1 } : {}) })),
  table('applicant', ['id', 'companyId', 'name', 'primaryPhone', 'alternatePhones', 'email', 'addressLine1', 'city', 'state', 'pincode', 'dateOfBirth', 'customFields', 'panMasked', 'mergedIntoId', 'createdAt', 'updatedAt'], (tx, companyId, select, afterId) =>
    tx.applicant.findMany({ where: { companyId }, select, orderBy: { id: 'asc' }, take: PAGE_ROWS, ...(afterId ? { cursor: { id: afterId }, skip: 1 } : {}) })),
  table('applicant-consent', ['id', 'companyId', 'applicantId', 'given', 'source', 'actorId', 'createdAt'], (tx, companyId, select, afterId) =>
    tx.applicantConsent.findMany({ where: { companyId }, select, orderBy: { id: 'asc' }, take: PAGE_ROWS, ...(afterId ? { cursor: { id: afterId }, skip: 1 } : {}) })),
  table('applicant-merge', ['id', 'companyId', 'survivorId', 'mergedId', 'mergedById', 'createdAt'], (tx, companyId, select, afterId) =>
    tx.applicantMerge.findMany({ where: { companyId }, select, orderBy: { id: 'asc' }, take: PAGE_ROWS, ...(afterId ? { cursor: { id: afterId }, skip: 1 } : {}) })),
  table('applicant-distinct-pair', ['id', 'companyId', 'applicantAId', 'applicantBId', 'decidedById', 'decidedAt'], (tx, companyId, select, afterId) =>
    tx.applicantDistinctPair.findMany({ where: { companyId }, select, orderBy: { id: 'asc' }, take: PAGE_ROWS, ...(afterId ? { cursor: { id: afterId }, skip: 1 } : {}) })),
  table('inquiry-temperature', ['id', 'companyId', 'name', 'isActive', 'sortOrder', 'createdAt', 'updatedAt'], (tx, companyId, select, afterId) =>
    tx.inquiryTemperature.findMany({ where: { companyId }, select, orderBy: { id: 'asc' }, take: PAGE_ROWS, ...(afterId ? { cursor: { id: afterId }, skip: 1 } : {}) })),
  table('lead-stage', ['id', 'companyId', 'name', 'sortOrder', 'isActive', 'isDefault', 'createdAt', 'updatedAt'], (tx, companyId, select, afterId) =>
    tx.leadStage.findMany({ where: { companyId }, select, orderBy: { id: 'asc' }, take: PAGE_ROWS, ...(afterId ? { cursor: { id: afterId }, skip: 1 } : {}) })),
  table('inquiry', ['id', 'companyId', 'applicantId', 'projectId', 'sourceId', 'inquiryTypeId', 'budgetMinPaise', 'budgetMaxPaise', 'preferredUnitTypeId', 'temperatureId', 'stageId', 'assignedToId', 'createdById', 'status', 'convertedAt', 'nextFollowupAt', 'lastEscalatedAt', 'customFields', 'createdAt', 'updatedAt'], (tx, companyId, select, afterId) =>
    tx.inquiry.findMany({ where: { companyId }, select, orderBy: { id: 'asc' }, take: PAGE_ROWS, ...(afterId ? { cursor: { id: afterId }, skip: 1 } : {}) })),
  table('inquiry-assignment', ['id', 'companyId', 'inquiryId', 'fromUserId', 'toUserId', 'assignmentType', 'actorId', 'reason', 'createdAt'], (tx, companyId, select, afterId) =>
    tx.inquiryAssignment.findMany({ where: { companyId }, select, orderBy: { id: 'asc' }, take: PAGE_ROWS, ...(afterId ? { cursor: { id: afterId }, skip: 1 } : {}) })),
  table('inquiry-stage-history', ['id', 'companyId', 'inquiryId', 'fromStageId', 'toStageId', 'changedById', 'isAdministrative', 'changedAt'], (tx, companyId, select, afterId) =>
    tx.inquiryStageHistory.findMany({ where: { companyId }, select, orderBy: { id: 'asc' }, take: PAGE_ROWS, ...(afterId ? { cursor: { id: afterId }, skip: 1 } : {}) })),
  table('dump-reason', ['id', 'companyId', 'name', 'isActive', 'sortOrder', 'createdAt', 'updatedAt'], (tx, companyId, select, afterId) =>
    tx.dumpReason.findMany({ where: { companyId }, select, orderBy: { id: 'asc' }, take: PAGE_ROWS, ...(afterId ? { cursor: { id: afterId }, skip: 1 } : {}) })),
  table('inquiry-disposition-history', ['id', 'companyId', 'inquiryId', 'fromStatus', 'toStatus', 'reasonId', 'remarks', 'changedById', 'changedAt'], (tx, companyId, select, afterId) =>
    tx.inquiryDispositionHistory.findMany({ where: { companyId }, select, orderBy: { id: 'asc' }, take: PAGE_ROWS, ...(afterId ? { cursor: { id: afterId }, skip: 1 } : {}) })),
  table('project-assignment-pool', ['id', 'companyId', 'projectId', 'userId', 'isActive', 'pausedReason', 'lastAssignedAt', 'sortOrder', 'createdAt', 'updatedAt'], (tx, companyId, select, afterId) =>
    tx.projectAssignmentPool.findMany({ where: { companyId }, select, orderBy: { id: 'asc' }, take: PAGE_ROWS, ...(afterId ? { cursor: { id: afterId }, skip: 1 } : {}) })),
  table('follow-up', ['id', 'companyId', 'inquiryId', 'typeId', 'notes', 'outcome', 'interactionAt', 'nextActionAt', 'scheduledAt', 'venue', 'createdById', 'createdAt', 'updatedAt'], (tx, companyId, select, afterId) =>
    tx.followUp.findMany({ where: { companyId }, select, orderBy: { id: 'asc' }, take: PAGE_ROWS, ...(afterId ? { cursor: { id: afterId }, skip: 1 } : {}) })),
  table('sms-template', ['id', 'companyId', 'name', 'dltTemplateId', 'senderId', 'headerId', 'body', 'isActive', 'sortOrder', 'createdAt', 'updatedAt'], (tx, companyId, select, afterId) =>
    tx.smsTemplate.findMany({ where: { companyId }, select, orderBy: { id: 'asc' }, take: PAGE_ROWS, ...(afterId ? { cursor: { id: afterId }, skip: 1 } : {}) })),
  table('communication-log', ['id', 'companyId', 'inquiryId', 'applicantId', 'channel', 'toAddress', 'subject', 'body', 'status', 'sentAt', 'createdById', 'createdAt'], (tx, companyId, select, afterId) =>
    tx.communicationLog.findMany({ where: { companyId }, select, orderBy: { id: 'asc' }, take: PAGE_ROWS, ...(afterId ? { cursor: { id: afterId }, skip: 1 } : {}) })),
  table('applicant-address', ['id', 'companyId', 'applicantId', 'addressType', 'line1', 'line2', 'city', 'state', 'stateCode', 'pincode', 'createdAt', 'updatedAt'], (tx, companyId, select, afterId) =>
    tx.applicantAddress.findMany({ where: { companyId }, select, orderBy: { id: 'asc' }, take: PAGE_ROWS, ...(afterId ? { cursor: { id: afterId }, skip: 1 } : {}) })),
  table('applicant-document', ['id', 'companyId', 'applicantId', 'documentTypeId', 'originalName', 'mimeType', 'sizeBytes', 'uploadedById', 'createdAt'], (tx, companyId, select, afterId) =>
    tx.applicantDocument.findMany({ where: { companyId }, select, orderBy: { id: 'asc' }, take: PAGE_ROWS, ...(afterId ? { cursor: { id: afterId }, skip: 1 } : {}) })),
  table('cancellation-rule', ['id', 'companyId', 'name', 'deductionType', 'deductionPercent', 'deductionAmountPaise', 'forfeitBookingAmount', 'isActive', 'sortOrder', 'createdAt', 'updatedAt'], (tx, companyId, select, afterId) =>
    tx.cancellationRule.findMany({ where: { companyId }, select, orderBy: { id: 'asc' }, take: PAGE_ROWS, ...(afterId ? { cursor: { id: afterId }, skip: 1 } : {}) })),
  table('booking', ['id', 'companyId', 'unitId', 'primaryApplicantId', 'bookingNumber', 'status', 'agreedPricePaise', 'placeOfSupplyStateCode', 'paymentPlanTemplateId', 'interestRuleId', 'interestFromDate', 'brokerId', 'sourceInquiryId', 'bookingDate', 'allotmentDate', 'registrationDate', 'cancelledAt', 'createdById', 'createdAt', 'updatedAt'], (tx, companyId, select, afterId) =>
    tx.booking.findMany({ where: { companyId }, select, orderBy: { id: 'asc' }, take: PAGE_ROWS, ...(afterId ? { cursor: { id: afterId }, skip: 1 } : {}) })),
  table('booking-co-applicant', ['id', 'companyId', 'bookingId', 'applicantId', 'ordinal', 'createdAt'], (tx, companyId, select, afterId) =>
    tx.bookingCoApplicant.findMany({ where: { companyId }, select, orderBy: { id: 'asc' }, take: PAGE_ROWS, ...(afterId ? { cursor: { id: afterId }, skip: 1 } : {}) })),
  table('booking-cost-line', ['id', 'companyId', 'bookingId', 'kind', 'chargeTypeId', 'label', 'baseAmountPaise', 'gstRateId', 'gstRatePercentSnapshot', 'cgstPaise', 'sgstPaise', 'igstPaise', 'lineTotalPaise', 'sortOrder', 'createdAt'], (tx, companyId, select, afterId) =>
    tx.bookingCostLine.findMany({ where: { companyId }, select, orderBy: { id: 'asc' }, take: PAGE_ROWS, ...(afterId ? { cursor: { id: afterId }, skip: 1 } : {}) })),
  table('payment-plan', ['id', 'companyId', 'bookingId', 'templateId', 'name', 'isCustom', 'version', 'isActive', 'createdById', 'createdAt', 'updatedAt'], (tx, companyId, select, afterId) =>
    tx.paymentPlan.findMany({ where: { companyId }, select, orderBy: { id: 'asc' }, take: PAGE_ROWS, ...(afterId ? { cursor: { id: afterId }, skip: 1 } : {}) })),
  table('installment', ['id', 'companyId', 'bookingId', 'planId', 'seq', 'label', 'milestoneType', 'milestoneSeq', 'dueDate', 'amountPaise', 'milestonePercent', 'allocatedPaise', 'status', 'isActive', 'stageRaiseId', 'createdAt', 'updatedAt'], (tx, companyId, select, afterId) =>
    tx.installment.findMany({ where: { companyId }, select, orderBy: { id: 'asc' }, take: PAGE_ROWS, ...(afterId ? { cursor: { id: afterId }, skip: 1 } : {}) })),
  table('ledger-entry', ['id', 'companyId', 'bookingId', 'entryType', 'signedAmountPaise', 'installmentId', 'receiptId', 'reversalOfEntryId', 'reason', 'effectiveDate', 'createdById', 'createdAt'], (tx, companyId, select, afterId) =>
    tx.ledgerEntry.findMany({ where: { companyId }, select, orderBy: { id: 'asc' }, take: PAGE_ROWS, ...(afterId ? { cursor: { id: afterId }, skip: 1 } : {}) })),
  table('receipt', ['id', 'companyId', 'bookingId', 'receiptNumber', 'fyLabel', 'seqValue', 'receiptDate', 'mode', 'grossAmountPaise', 'receiptTypeId', 'bankId', 'instrumentNumber', 'instrumentDate', 'utr', 'clearanceStatus', 'isReversed', 'reversalReason', 'reprintCount', 'createdById', 'createdAt', 'updatedAt'], (tx, companyId, select, afterId) =>
    tx.receipt.findMany({ where: { companyId }, select, orderBy: { id: 'asc' }, take: PAGE_ROWS, ...(afterId ? { cursor: { id: afterId }, skip: 1 } : {}) })),
  table('receipt-allocation', ['id', 'companyId', 'receiptId', 'installmentId', 'amountPaise', 'createdAt'], (tx, companyId, select, afterId) =>
    tx.receiptAllocation.findMany({ where: { companyId }, select, orderBy: { id: 'asc' }, take: PAGE_ROWS, ...(afterId ? { cursor: { id: afterId }, skip: 1 } : {}) })),
  table('cheque-status-event', ['id', 'companyId', 'receiptId', 'status', 'eventDate', 'reason', 'createdById', 'createdAt'], (tx, companyId, select, afterId) =>
    tx.chequeStatusEvent.findMany({ where: { companyId }, select, orderBy: { id: 'asc' }, take: PAGE_ROWS, ...(afterId ? { cursor: { id: afterId }, skip: 1 } : {}) })),
  table('transfer', ['id', 'companyId', 'fromBookingId', 'toBookingId', 'transferType', 'transferFeeRuleId', 'transferFeePaise', 'carryForwardPaise', 'reason', 'createdById', 'createdAt'], (tx, companyId, select, afterId) =>
    tx.transfer.findMany({ where: { companyId }, select, orderBy: { id: 'asc' }, take: PAGE_ROWS, ...(afterId ? { cursor: { id: afterId }, skip: 1 } : {}) })),
  table('cancellation', ['id', 'companyId', 'bookingId', 'cancellationType', 'cancellationRuleId', 'deductionTypeSnapshot', 'deductionPaise', 'refundablePaise', 'reason', 'createdById', 'createdAt'], (tx, companyId, select, afterId) =>
    tx.cancellation.findMany({ where: { companyId }, select, orderBy: { id: 'asc' }, take: PAGE_ROWS, ...(afterId ? { cursor: { id: afterId }, skip: 1 } : {}) })),
  table('refund', ['id', 'companyId', 'bookingId', 'cancellationId', 'amountPaise', 'status', 'mode', 'approvedById', 'approvedAt', 'createdById', 'createdAt', 'updatedAt'], (tx, companyId, select, afterId) =>
    tx.refund.findMany({ where: { companyId }, select, orderBy: { id: 'asc' }, take: PAGE_ROWS, ...(afterId ? { cursor: { id: afterId }, skip: 1 } : {}) })),
  table('payment-voucher', ['id', 'companyId', 'bookingId', 'refundId', 'amountPaise', 'mode', 'bankId', 'instrumentNumber', 'instrumentDate', 'status', 'createdById', 'createdAt', 'updatedAt'], (tx, companyId, select, afterId) =>
    tx.paymentVoucher.findMany({ where: { companyId }, select, orderBy: { id: 'asc' }, take: PAGE_ROWS, ...(afterId ? { cursor: { id: afterId }, skip: 1 } : {}) })),
  table('extra-charge', ['id', 'companyId', 'bookingId', 'chargeTypeId', 'label', 'baseAmountPaise', 'gstRateId', 'gstRatePercentSnapshot', 'cgstPaise', 'sgstPaise', 'igstPaise', 'lineTotalPaise', 'createdById', 'createdAt'], (tx, companyId, select, afterId) =>
    tx.extraCharge.findMany({ where: { companyId }, select, orderBy: { id: 'asc' }, take: PAGE_ROWS, ...(afterId ? { cursor: { id: afterId }, skip: 1 } : {}) })),
  table('tds-deduction', ['id', 'companyId', 'bookingId', 'receiptId', 'sectionSnapshot', 'ratePercentSnapshot', 'deductedPaise', 'receivableLedgerEntryId', 'createdById', 'createdAt'], (tx, companyId, select, afterId) =>
    tx.tdsDeduction.findMany({ where: { companyId }, select, orderBy: { id: 'asc' }, take: PAGE_ROWS, ...(afterId ? { cursor: { id: afterId }, skip: 1 } : {}) })),
  table('tds-certificate', ['id', 'companyId', 'tdsDeductionId', 'certificateNumber', 'certificateDate', 'adjustmentLedgerEntryId', 'createdById', 'createdAt'], (tx, companyId, select, afterId) =>
    tx.tdsCertificate.findMany({ where: { companyId }, select, orderBy: { id: 'asc' }, take: PAGE_ROWS, ...(afterId ? { cursor: { id: afterId }, skip: 1 } : {}) })),
  table('interest-accrual', ['id', 'companyId', 'bookingId', 'installmentId', 'interestRuleId', 'rateType', 'ratePercentSnapshot', 'periodStart', 'periodEnd', 'principalPaise', 'accruedPaise', 'ledgerEntryId', 'createdAt'], (tx, companyId, select, afterId) =>
    tx.interestAccrual.findMany({ where: { companyId }, select, orderBy: { id: 'asc' }, take: PAGE_ROWS, ...(afterId ? { cursor: { id: afterId }, skip: 1 } : {}) })),
  table('generated-document', ['id', 'companyId', 'bookingId', 'applicantId', 'receiptId', 'brokerId', 'documentType', 'templateId', 'originalName', 'mimeType', 'sizeBytes', 'isDuplicate', 'sourceDocumentId', 'createdById', 'createdAt'], (tx, companyId, select, afterId) =>
    tx.generatedDocument.findMany({ where: { companyId }, select, orderBy: { id: 'asc' }, take: PAGE_ROWS, ...(afterId ? { cursor: { id: afterId }, skip: 1 } : {}) })),
  table('document-dispatch', ['id', 'companyId', 'generatedDocumentId', 'bookingId', 'applicantId', 'recipientAddress', 'channel', 'templateSnapshot', 'status', 'attemptOfDispatchId', 'createdById', 'createdAt', 'updatedAt'], (tx, companyId, select, afterId) =>
    tx.documentDispatch.findMany({ where: { companyId }, select, orderBy: { id: 'asc' }, take: PAGE_ROWS, ...(afterId ? { cursor: { id: afterId }, skip: 1 } : {}) })),
  table('broker', ['id', 'companyId', 'name', 'phone', 'email', 'reraAgentNo', 'panMasked', 'isActive', 'deactivatedAt', 'createdAt', 'updatedAt'], (tx, companyId, select, afterId) =>
    tx.broker.findMany({ where: { companyId }, select, orderBy: { id: 'asc' }, take: PAGE_ROWS, ...(afterId ? { cursor: { id: afterId }, skip: 1 } : {}) })),
  table('broker-bank-detail', ['id', 'companyId', 'brokerId', 'accountHolder', 'ifsc', 'bankName', 'isPrimary', 'createdAt'], (tx, companyId, select, afterId) =>
    tx.brokerBankDetail.findMany({ where: { companyId }, select, orderBy: { id: 'asc' }, take: PAGE_ROWS, ...(afterId ? { cursor: { id: afterId }, skip: 1 } : {}) })),
  table('broker-commission-rule', ['id', 'companyId', 'brokerId', 'projectId', 'commissionType', 'flatPercent', 'flatPaise', 'milestonesJson', 'isActive', 'createdAt', 'updatedAt'], (tx, companyId, select, afterId) =>
    tx.brokerCommissionRule.findMany({ where: { companyId }, select, orderBy: { id: 'asc' }, take: PAGE_ROWS, ...(afterId ? { cursor: { id: afterId }, skip: 1 } : {}) })),
  table('broker-commission-slab', ['id', 'companyId', 'ruleId', 'seq', 'fromPaise', 'toPaise', 'ratePercent'], (tx, companyId, select, afterId) =>
    tx.brokerCommissionSlab.findMany({ where: { companyId }, select, orderBy: { id: 'asc' }, take: PAGE_ROWS, ...(afterId ? { cursor: { id: afterId }, skip: 1 } : {}) })),
  table('broker-booking-commission', ['id', 'companyId', 'bookingId', 'brokerId', 'ruleId', 'totalCommissionPaise', 'computedAt'], (tx, companyId, select, afterId) =>
    tx.brokerBookingCommission.findMany({ where: { companyId }, select, orderBy: { id: 'asc' }, take: PAGE_ROWS, ...(afterId ? { cursor: { id: afterId }, skip: 1 } : {}) })),
  table('commission-ledger-entry', ['id', 'companyId', 'brokerId', 'bookingId', 'entryType', 'signedAmountPaise', 'milestonePercent', 'reversalOfEntryId', 'reason', 'effectiveDate', 'createdById', 'createdAt'], (tx, companyId, select, afterId) =>
    tx.commissionLedgerEntry.findMany({ where: { companyId }, select, orderBy: { id: 'asc' }, take: PAGE_ROWS, ...(afterId ? { cursor: { id: afterId }, skip: 1 } : {}) })),
  table('commission-payment', ['id', 'companyId', 'brokerId', 'amountPaise', 'status', 'mode', 'bankId', 'instrumentNumber', 'approvedById', 'approvedAt', 'paidAt', 'createdById', 'createdAt'], (tx, companyId, select, afterId) =>
    tx.commissionPayment.findMany({ where: { companyId }, select, orderBy: { id: 'asc' }, take: PAGE_ROWS, ...(afterId ? { cursor: { id: afterId }, skip: 1 } : {}) })),
  table('broker-noc', ['id', 'companyId', 'bookingId', 'brokerId', 'status', 'reason', 'requestedById', 'approvedById', 'approvedAt', 'createdAt'], (tx, companyId, select, afterId) =>
    tx.brokerNoc.findMany({ where: { companyId }, select, orderBy: { id: 'asc' }, take: PAGE_ROWS, ...(afterId ? { cursor: { id: afterId }, skip: 1 } : {}) })),
  table('applicant-change-request', ['id', 'companyId', 'applicantId', 'requestedById', 'fieldChanges', 'status', 'reviewedById', 'reviewedAt', 'reviewNote', 'createdAt'], (tx, companyId, select, afterId) =>
    tx.applicantChangeRequest.findMany({ where: { companyId }, select, orderBy: { id: 'asc' }, take: PAGE_ROWS, ...(afterId ? { cursor: { id: afterId }, skip: 1 } : {}) })),
  table('ticket-category', ['id', 'companyId', 'name', 'sortOrder', 'isActive'], (tx, companyId, select, afterId) =>
    tx.ticketCategory.findMany({ where: { companyId }, select, orderBy: { id: 'asc' }, take: PAGE_ROWS, ...(afterId ? { cursor: { id: afterId }, skip: 1 } : {}) })),
  table('ticket', ['id', 'companyId', 'raisedById', 'applicantId', 'brokerId', 'categoryId', 'subject', 'status', 'slaByAt', 'createdAt', 'updatedAt', 'closedAt'], (tx, companyId, select, afterId) =>
    tx.ticket.findMany({ where: { companyId }, select, orderBy: { id: 'asc' }, take: PAGE_ROWS, ...(afterId ? { cursor: { id: afterId }, skip: 1 } : {}) })),
  table('ticket-message', ['id', 'companyId', 'ticketId', 'authorId', 'authorIsStaff', 'body', 'createdAt'], (tx, companyId, select, afterId) =>
    tx.ticketMessage.findMany({ where: { companyId }, select, orderBy: { id: 'asc' }, take: PAGE_ROWS, ...(afterId ? { cursor: { id: afterId }, skip: 1 } : {}) })),
  table('construction-update', ['id', 'companyId', 'projectId', 'title', 'description', 'publishedAt', 'createdById', 'createdAt'], (tx, companyId, select, afterId) =>
    tx.constructionUpdate.findMany({ where: { companyId }, select, orderBy: { id: 'asc' }, take: PAGE_ROWS, ...(afterId ? { cursor: { id: afterId }, skip: 1 } : {}) })),
  table('construction-update-media', ['id', 'companyId', 'constructionUpdateId', 'originalName', 'mimeType', 'sizeBytes', 'sortOrder', 'createdAt'], (tx, companyId, select, afterId) =>
    tx.constructionUpdateMedia.findMany({ where: { companyId }, select, orderBy: { id: 'asc' }, take: PAGE_ROWS, ...(afterId ? { cursor: { id: afterId }, skip: 1 } : {}) })),
  table('project-media', ['id', 'companyId', 'projectId', 'category', 'originalName', 'mimeType', 'sizeBytes', 'sortOrder', 'createdAt'], (tx, companyId, select, afterId) =>
    tx.projectMedia.findMany({ where: { companyId }, select, orderBy: { id: 'asc' }, take: PAGE_ROWS, ...(afterId ? { cursor: { id: afterId }, skip: 1 } : {}) })),
];
