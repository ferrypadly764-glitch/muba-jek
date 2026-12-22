import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import fs from 'node:fs';

// Phase 0 Security Verification Suite for MUBA DELIVERY FOOD + GoRide ("Dirty Dozen" Payloads)
export async function runDirtyDozenChecks() {
  const testEnv: RulesTestEnvironment = await initializeTestEnvironment({
    projectId: 'muba-delivery-food-test',
    firestore: {
      rules: fs.readFileSync('firestore.rules', 'utf8'),
    },
  });

  const driverCtx = testEnv.authenticatedContext('drv_081234567890');
  const otherCtx = testEnv.authenticatedContext('cust_other_user');
  const anonCtx = testEnv.unauthenticatedContext();

  // 1. Unauthenticated write to drivers must fail
  await assertFails(
    anonCtx.firestore().doc('drivers/drv_081234567890').set({ fullName: 'Hacker' }),
  );

  // 2. Shadow field injection on users must fail
  await assertFails(
    otherCtx.firestore().doc('users/cust_other_user').set({
      uid: 'cust_other_user',
      soundEnabled: true,
      vibrateEnabled: true,
      isAdmin: true,
    }),
  );

  // 3. Invalid photo payload in drivers must fail
  await assertFails(
    driverCtx.firestore().doc('drivers/drv_081234567890').set({
      uid: 'drv_081234567890',
      motorPhotoUrl: 'javascript:alert(1)',
    }),
  );

  // 4. Non-owner reading an offline driver's PII must fail
  await assertFails(
    otherCtx.firestore().doc('drivers/drv_081234567890').get(),
  );

  // 5. Spoofed customerUid on order creation must fail
  await assertFails(
    otherCtx.firestore().doc('orders/ORD-1').set({
      id: 'ORD-1',
      customerUid: 'someone_else',
      status: 'MENUNGGU_DRIVER',
    }),
  );

  // 6. Blanket un-scoped list query on drivers by non-admin must fail
  await assertFails(otherCtx.firestore().collection('drivers').get());

  // 7. Legitimate user prefs read by owner
  await assertSucceeds(
    otherCtx.firestore().doc('users/cust_other_user').get(),
  );

  await testEnv.cleanup();
}
