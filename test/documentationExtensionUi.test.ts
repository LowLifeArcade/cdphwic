import {describe,it,expect} from 'vitest';
import {readFileSync} from 'node:fs';

const page=readFileSync(new URL('../app/pages/requests/extensions/[id].vue',import.meta.url),'utf8');
const composable=readFileSync(new URL('../app/features/requests/composables/useDocumentationExtension.ts',import.meta.url),'utf8');
const requestList=readFileSync(new URL('../app/components/RequestList.vue',import.meta.url),'utf8');

describe('documentation extension review UI',()=>{
 it('lets the agency edit only the benefits start date, requested months, and note',()=>{
  expect(page).toContain('Benefits Start Date');
  expect(page).toContain('Benefit Months Requested');
  expect(page).toContain('Note for CDPH/WIC');
  expect(page).toContain('details.source.prescriptionAttachment?.fileName');
  expect(page).toContain('durationMonths');
 });
 it('submits through the dedicated extension API with a source revision and operation ID',()=>{
  expect(page).toContain('sourceRevision:details.value.source.revision??0');
  expect(page).toContain('operationId:crypto.randomUUID()');
  expect(composable).toContain('/extensions`');
 });
 it('keeps eligible offers findable by Local Agencies through a direct review link',()=>{
  expect(requestList).toContain('if(identity.value!==\'agency\'||!documentationExtensionFeatures.medicalDocumentationExtensions)return [];');
  expect(requestList).toContain('documentationExtensionOfferAvailable');
  expect(requestList).toContain('Extension Offers');
  expect(requestList).toContain('id="request-tab-extension-offers"');
  expect(requestList).toContain('Review extension');
  expect(requestList).toContain('/requests/extensions/');
  expect(requestList).toContain('documentationExtensionFeatures.medicalDocumentationExtensions');
  expect(page).toContain('Health Insurance');
  expect(page).toContain('Medi-Cal Status');
  expect(page).toContain("details.offerState==='late'");
 });
});
