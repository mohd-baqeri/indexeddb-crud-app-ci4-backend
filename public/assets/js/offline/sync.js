/*
|--------------------------------------------------------------------------
| Customers Management System - Offline Synchronization
|--------------------------------------------------------------------------
|
| Dependencies:
|   offline-db.js
|
| CI4 API:
|   POST /api/customers/sync
|
*/

const CMSSync = (() => {
  "use strict";

  const API_URL =
    (window.CMS_BASE_URL || window.location.origin).replace(/\/$/, "") +
    "/api/customers/sync";

  const MAX_BATCH_SIZE = 20;
  const RETRY_DELAY = 5000;
  const MAX_RETRY_DELAY = 300000;

  let isSyncing = false;
  let retryTimer = null;

  // ---------------------------------------------------------
  // Get queue operation
  // ---------------------------------------------------------

  function getQueueOperation(id) {
    return new Promise((resolve, reject) => {
      const tx = getDB().transaction("syncQueue", "readonly");

      const request = tx.objectStore("syncQueue").get(id);

      request.onsuccess = () => resolve(request.result || null);
      request.onerror = () => reject(request.error);
    });
  }

  // ---------------------------------------------------------
  // Update queue operation
  // ---------------------------------------------------------

  function updateQueueOperation(id, changes) {
    return new Promise((resolve, reject) => {
      const tx = getDB().transaction("syncQueue", "readwrite");

      const store = tx.objectStore("syncQueue");

      const request = store.get(id);

      request.onsuccess = () => {
        if (request.result) {
          store.put({
            ...request.result,
            ...changes,
          });
        }
      };

      tx.oncomplete = () => resolve(true);
      tx.onerror = () => reject(tx.error);
    });
  }

  // ---------------------------------------------------------
  // Delete queue operation
  // ---------------------------------------------------------

  function deleteQueueOperation(id) {
    return new Promise((resolve, reject) => {
      const tx = getDB().transaction("syncQueue", "readwrite");

      tx.objectStore("syncQueue").delete(id);

      tx.oncomplete = () => resolve(true);
      tx.onerror = () => reject(tx.error);
    });
  }

  // ---------------------------------------------------------
  // Recover interrupted operations
  // ---------------------------------------------------------

  async function recoverInterruptedOperations() {
    return new Promise((resolve, reject) => {
      const tx = getDB().transaction("syncQueue", "readwrite");

      const store = tx.objectStore("syncQueue");

      const request = store.openCursor();

      request.onsuccess = () => {
        const cursor = request.result;

        if (!cursor) return;

        const operation = cursor.value;

        if (operation.status === "syncing") {
          operation.status = "pending";

          cursor.update(operation);
        }

        cursor.continue();
      };

      tx.oncomplete = () => resolve(true);
      tx.onerror = () => reject(tx.error);
    });
  }

  // ---------------------------------------------------------
  // Prepare operation
  // ---------------------------------------------------------

  function prepareOperation(operation) {
    return {
      id: operation.id,

      action: operation.action,

      customerId: operation.customerId,

      serverId: operation.serverId ?? null,

      data: operation.data
        ? {
            firstname: operation.data.firstname,
            lastname: operation.data.lastname,
            email: operation.data.email,
            gender: operation.data.gender,
          }
        : null,
    };
  }

  // ---------------------------------------------------------
  // Send operation to CI4
  // ---------------------------------------------------------

  async function sendOperation(operation) {
    const response = await fetch(API_URL, {
      method: "POST",

      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
      },

      body: JSON.stringify({
        operations: [prepareOperation(operation)],
      }),
    });

    if (!response.ok) {
      throw new Error(`HTTP error: ${response.status}`);
    }

    const result = await response.json();

    if (!result.success || !Array.isArray(result.results)) {
      throw new Error(result.message || "Invalid synchronization response.");
    }

    const item = result.results.find(
      (r) => Number(r.id) === Number(operation.id),
    );

    if (!item || !item.success) {
      throw new Error(item?.message || "Operation synchronization failed.");
    }

    return item;
  }

  // ---------------------------------------------------------
  // Complete create operation
  // ---------------------------------------------------------

  async function completeCreate(operation, result) {
    if (result.serverId == null) {
      throw new Error("Missing server customer ID.");
    }

    return new Promise((resolve, reject) => {
      const tx = getDB().transaction(["customers", "syncQueue"], "readwrite");

      const customers = tx.objectStore("customers");
      const queue = tx.objectStore("syncQueue");

      const customerRequest = customers.get(operation.customerId);

      customerRequest.onsuccess = () => {
        const customer = customerRequest.result;

        const queueRequest = queue.get(operation.id);

        queueRequest.onsuccess = () => {
          const current = queueRequest.result;

          if (customer) {
            customer.serverId = result.serverId;

            customers.put(customer);
          }

          if (!current) return;

          const unchanged =
            current.updatedAt === operation.updatedAt &&
            current.action === "create";

          if (unchanged && customer) {
            customer.serverId = Number(result.serverId);

            customer.syncStatus = "synced";

            customers.put(customer);

            queue.delete(operation.id);
          } else if (customer && current.action === "create") {
            current.action = "update";

            current.serverId = result.serverId;

            current.data = {
              firstname: customer.firstname,
              lastname: customer.lastname,
              email: customer.email,
              gender: customer.gender,
            };

            current.status = "pending";
            current.attempts = 0;
            current.updatedAt = Date.now();

            queue.put(current);
          }
        };
      };

      tx.oncomplete = () => resolve(true);
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  }

  // ---------------------------------------------------------
  // Complete update/delete operation
  // ---------------------------------------------------------

  async function completeOperation(operation) {
    const current = await getQueueOperation(operation.id);

    if (!current) return;

    const unchanged =
      current.updatedAt === operation.updatedAt &&
      current.action === operation.action;

    if (!unchanged) return;

    await deleteQueueOperation(operation.id);

    if (operation.action === "update") {
      await markCustomerSynced(operation.customerId);
    }
  }

  // ---------------------------------------------------------
  // Mark customer as synchronized
  // ---------------------------------------------------------

  async function markCustomerSynced(localId) {
    return new Promise((resolve, reject) => {
      const tx = getDB().transaction(["customers", "syncQueue"], "readwrite");

      const customers = tx.objectStore("customers");
      const queue = tx.objectStore("syncQueue");

      const queueRequest = queue
        .index("customerId")
        .getAll(IDBKeyRange.only(localId));

      const request = queue
        .index("customerId")
        .openCursor(IDBKeyRange.only(localId));

      queueRequest.onsuccess = () => {
        const operations = queueRequest.result;

        // Do not mark synced if another operation remains.
        if (operations.length > 0) {
          return;
        }

        const customerRequest = customers.get(localId);

        customerRequest.onsuccess = () => {
          const customer = customerRequest.result;

          if (customer) {
            customer.syncStatus = "synced";

            customers.put(customer);
          }
        };
      };

      tx.oncomplete = () => resolve(true);
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  }

  // ---------------------------------------------------------
  // Process successful operation
  // ---------------------------------------------------------

  async function processSuccess(operation, result) {
    if (operation.action === "create") {
      await completeCreate(operation, result);
    } else {
      await completeOperation(operation);
    }
  }

  // ---------------------------------------------------------
  // Process failed operation
  // ---------------------------------------------------------

  async function processFailure(operation, error) {
    const current = await getQueueOperation(operation.id);

    if (!current) return;

    const attempts = (current.attempts || 0) + 1;

    const delay = Math.min(
      RETRY_DELAY * Math.pow(2, attempts - 1),
      MAX_RETRY_DELAY,
    );

    await updateQueueOperation(operation.id, {
      status: "pending",

      attempts,

      lastError: error.message,

      nextRetryAt: Date.now() + delay,
    });

    console.error("Sync failed:", error.message);
  }

  // ---------------------------------------------------------
  // Schedule retry
  // ---------------------------------------------------------

  function scheduleRetry(delay = RETRY_DELAY) {
    clearTimeout(retryTimer);

    retryTimer = setTimeout(() => {
      if (navigator.onLine) {
        syncNow().catch(console.error);
      }
    }, delay);
  }

  // ---------------------------------------------------------
  // Main synchronization function
  // ---------------------------------------------------------

  async function syncNow() {
    if (isSyncing) {
      return {
        success: false,
        reason: "already_syncing",
      };
    }

    if (!navigator.onLine) {
      return {
        success: false,
        reason: "offline",
      };
    }

    isSyncing = true;

    let successful = 0;
    let failed = 0;
    let processed = 0;

    try {
      await cmsDBReady;

      await recoverInterruptedOperations();

      while (processed < MAX_BATCH_SIZE) {
        if (!navigator.onLine) break;

        const pending = await getPendingSync();

        const now = Date.now();

        const operation = pending
          .filter((item) => !item.nextRetryAt || item.nextRetryAt <= now)
          .sort((a, b) => a.id - b.id)[0];

        if (!operation) break;

        await updateQueueOperation(operation.id, {
          status: "syncing",
        });

        try {
          const result = await sendOperation(operation);

          await processSuccess(operation, result);

          successful++;
        } catch (error) {
          await processFailure(operation, error);

          failed++;
        }

        processed++;
      }

      const remaining = await getPendingSync();

      await setDBSetting("lastSyncAttempt", Date.now());

      if (failed === 0 && remaining.length === 0) {
        await setDBSetting("lastSuccessfulSync", Date.now());
      }

      if (remaining.length > 0) {
        const nextRetry = Math.min(
          ...remaining.map((item) => item.nextRetryAt || Date.now() + 1000),
        );

        scheduleRetry(Math.max(1000, nextRetry - Date.now()));
      }

      return {
        success: failed === 0,
        successful,
        failed,
        remaining: remaining.length,
      };
    } finally {
      isSyncing = false;
    }
  }

  // ---------------------------------------------------------
  // Browser events
  // ---------------------------------------------------------

  function registerEvents() {
    window.addEventListener("online", () => {
      console.log("Internet restored. Starting synchronization.");

      syncNow().catch(console.error);
    });

    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "visible" && navigator.onLine) {
        syncNow().catch(console.error);
      }
    });

    setInterval(() => {
      if (
        navigator.onLine &&
        document.visibilityState === "visible" &&
        !isSyncing
      ) {
        syncNow().catch(console.error);
      }
    }, 30000);
  }

  // ---------------------------------------------------------
  // Initialization
  // ---------------------------------------------------------

  async function init() {
    await cmsDBReady;

    await recoverInterruptedOperations();

    registerEvents();

    if (!navigator.onLine) {
      console.log("CMS initialized in offline mode.");
      return;
    }

    try {
      const initialCompleted = await getDBSetting("initialSyncCompleted");

      // Download server customers on first installation.
      if (!initialCompleted) {
        console.log("Starting initial synchronization...");
        await initialSync();
      }

      console.log("Starting pending synchronization...");

      // Process pending local operations.
      await syncNow();
    } catch (error) {
      console.error("Synchronization initialization failed:", error);
    }

    console.log("CMS Sync Engine initialized.");
  }

  // ---------------------------------------------------------
  // Initial Synchronization (MySQL -> IndexedDB)
  // ---------------------------------------------------------

  async function initialSync() {
    if (!navigator.onLine) {
      throw new Error("Internet connection unavailable.");
    }

    await cmsDBReady;

    const API_URL =
      (window.CMS_BASE_URL || window.location.origin).replace(/\/$/, "") +
      "/api/customers/sync/initial";

    try {
      const response = await fetch(API_URL, {
        method: "GET",
        headers: {
          Accept: "application/json",
        },
        cache: "no-store",
      });

      if (!response.ok) {
        throw new Error(`Initial sync failed. HTTP ${response.status}`);
      }

      const result = await response.json();

      if (!result.success || !Array.isArray(result.customers)) {
        throw new Error(result.message || "Invalid initial sync response.");
      }

      // Merge server records without overwriting local changes.
      const mergeResult = await mergeInitialCustomers(result.customers);

      // Refresh the customer list if OfflineApp is available.
      if (
        window.OfflineApp &&
        typeof window.OfflineApp.loadCustomers === "function"
      ) {
        await window.OfflineApp.loadCustomers();
      }

      await setDBSetting("lastInitialSync", result.lastSync || Date.now());

      console.log("Initial synchronization completed:", mergeResult);

      return {
        success: true,
        count: result.customers.length,
        ...mergeResult,
      };
    } catch (error) {
      console.error("Initial synchronization failed:", error);

      throw error;
    }
  }

  // ---------------------------------------------------------
  // Public API
  // ---------------------------------------------------------

  return {
    init,
    syncNow,
    initialSync,
    isSyncing: () => isSyncing,
  };
})();

// Start synchronization after page loads.

// document.addEventListener("DOMContentLoaded", () => {
//   window.CMSSync = CMSSync;

//   CMSSync.init().catch((error) => {
//     console.error("Sync initialization failed:", error);
//   });
// });
window.CMSSync = CMSSync;

window.CMSSyncReady = CMSSync.init().catch((error) => {
  console.error("Sync initialization failed:", error);
});
