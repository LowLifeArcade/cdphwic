import {describe,expect,it} from 'vitest';
import {documentationExtensionFeatureDefaults,documentationExtensionFeatureFlags} from '../shared/featureFlags';

describe('medical documentation extension feature flag',()=>{
 it('defaults off and is enabled only by an explicit true value',()=>{
  expect(documentationExtensionFeatureDefaults.medicalDocumentationExtensions).toBe(false);
  expect(documentationExtensionFeatureFlags({}).medicalDocumentationExtensions).toBe(false);
  expect(documentationExtensionFeatureFlags({medicalDocumentationExtensions:'false'}).medicalDocumentationExtensions).toBe(false);
  expect(documentationExtensionFeatureFlags({medicalDocumentationExtensions:'true'}).medicalDocumentationExtensions).toBe(true);
 });
});
