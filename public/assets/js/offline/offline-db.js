/*
|--------------------------------------------------------------------------
| CMS IndexedDB Database
|--------------------------------------------------------------------------
|
| Database: CMS_Database
| Version: 1
|
| Object Stores:
|   1. customers
|   2. syncQueue
|   3. settings
|
*/

const CMS_DB_NAME = "CMS_Database";
const CMS_DB_VERSION = 1;

let cmsDB = null;

/*
|--------------------------------------------------------------------------
| Database Initialization
|--------------------------------------------------------------------------
*/

function initDB() {
  return new Promise((resolve, reject) => {
    if (!("indexedDB" in window)) {
      reject(new Error("IndexedDB is not supported."));
      return;
    }

    const request = indexedDB.open(CMS_DB_NAME, CMS_DB_VERSION);

    // Create database structure
    request.onupgradeneeded = (event) => {
      const db = event.target.result;

      // Customers store
      if (!db.objectStoreNames.contains("customers")) {
        const customers = db.createObjectStore("customers", {
          keyPath: "id",
        });

        customers.createIndex("serverId", "serverId", { unique: false });

        customers.createIndex("email", "email", { unique: false });

        customers.createIndex("syncStatus", "syncStatus", { unique: false });
      }

      // Synchronization queue
      if (!db.objectStoreNames.contains("syncQueue")) {
        const queue = db.createObjectStore("syncQueue", {
          keyPath: "id",
          autoIncrement: true,
        });

        queue.createIndex("customerId", "customerId", { unique: false });

        queue.createIndex("status", "status", { unique: false });
      }

      // Application settings
      if (!db.objectStoreNames.contains("settings")) {
        db.createObjectStore("settings", {
          keyPath: "key",
        });
      }
    };

    request.onsuccess = (event) => {
      cmsDB = event.target.result;

      cmsDB.onversionchange = () => {
        cmsDB.close();
        cmsDB = null;
      };

      console.log("CMS IndexedDB initialized.");

      resolve(cmsDB);
    };

    request.onerror = () => {
      reject(request.error);
    };

    request.onblocked = () => {
      console.warn("Database upgrade is blocked by another open tab.");
    };
  });
}

/*
|--------------------------------------------------------------------------
| Database Connection
|--------------------------------------------------------------------------
*/

function getDB() {
  if (!cmsDB) {
    throw new Error("Database is not initialized. Call initDB() first.");
  }

  return cmsDB;
}

/*
|--------------------------------------------------------------------------
| Generate Local UUID
|--------------------------------------------------------------------------
*/

function generateLocalId() {
  if (crypto.randomUUID) {
    return crypto.randomUUID();
  }

  return Date.now().toString(36) + Math.random().toString(36).substring(2);
}

/*
|--------------------------------------------------------------------------
| Transaction Helper
|--------------------------------------------------------------------------
*/

function dbTransaction(stores, mode, callback) {
  return new Promise((resolve, reject) => {
    const db = getDB();

    const transaction = db.transaction(stores, mode);

    let result;

    transaction.oncomplete = () => {
      resolve(result);
    };

    transaction.onerror = () => {
      reject(transaction.error);
    };

    transaction.onabort = () => {
      reject(transaction.error || new Error("Database transaction aborted."));
    };

    try {
      result = callback(transaction);
    } catch (error) {
      transaction.abort();
      reject(error);
    }
  });
}

/*
|--------------------------------------------------------------------------
| Add Customer
|--------------------------------------------------------------------------
*/

async function addCustomer(customerData) {
  const now = Date.now();

  const customer = {
    id: generateLocalId(),
    serverId: null,
    firstname: customerData.firstname.trim(),
    lastname: customerData.lastname.trim(),
    email: customerData.email.trim(),
    gender: customerData.gender,
    syncStatus: "pending",
    createdAt: now,
    updatedAt: now,
  };

  await dbTransaction(
    ["customers", "syncQueue"],
    "readwrite",
    (transaction) => {
      transaction.objectStore("customers").add(customer);

      transaction.objectStore("syncQueue").add({
        customerId: customer.id,
        action: "create",
        data: customer,
        status: "pending",
        createdAt: now,
        updatedAt: now,
      });
    },
  );

  return customer;
}

/*
|--------------------------------------------------------------------------
| Get All Customers
|--------------------------------------------------------------------------
*/

function getAllCustomers() {
  return new Promise((resolve, reject) => {
    const transaction = getDB().transaction("customers", "readonly");

    const request = transaction.objectStore("customers").getAll();

    request.onsuccess = () => {
      resolve(request.result);
    };

    request.onerror = () => {
      reject(request.error);
    };
  });
}

/*
|--------------------------------------------------------------------------
| Get Single Customer
|--------------------------------------------------------------------------
*/

function getCustomer(id) {
  return new Promise((resolve, reject) => {
    const transaction = getDB().transaction("customers", "readonly");

    const request = transaction.objectStore("customers").get(id);

    request.onsuccess = () => {
      resolve(request.result || null);
    };

    request.onerror = () => {
      reject(request.error);
    };
  });
}

/*
|--------------------------------------------------------------------------
| Update Customer
|--------------------------------------------------------------------------
*/

async function updateCustomer(id, customerData) {
  const existingCustomer = await getCustomer(id);

  if (!existingCustomer) {
    throw new Error("Customer not found.");
  }

  const now = Date.now();

  const updatedCustomer = {
    ...existingCustomer,
    firstname: customerData.firstname.trim(),
    lastname: customerData.lastname.trim(),
    email: customerData.email.trim(),
    gender: customerData.gender,
    syncStatus: "pending",
    updatedAt: now,
  };

  await dbTransaction(
    ["customers", "syncQueue"],
    "readwrite",
    (transaction) => {
      const customers = transaction.objectStore("customers");

      const queue = transaction.objectStore("syncQueue");

      customers.put(updatedCustomer);

      // Find existing pending operation for this customer.
      const index = queue.index("customerId");

      const request = index.openCursor(IDBKeyRange.only(id));

      request.onsuccess = () => {
        const cursor = request.result;

        if (cursor) {
          const operation = cursor.value;

          if (operation.action === "create") {
            // Customer has not reached the server yet.
            operation.data = updatedCustomer;
            operation.updatedAt = now;

            cursor.update(operation);
          } else if (operation.action === "update") {
            operation.data = updatedCustomer;
            operation.updatedAt = now;

            cursor.update(operation);
          }

          cursor.continue();
        } else {
          // Existing server customer needs an update.
          if (updatedCustomer.serverId !== null) {
            queue.add({
              customerId: id,
              action: "update",
              serverId: updatedCustomer.serverId,
              //   data: updatedCustomer,
              data: {
                firstname: updatedCustomer.firstname,
                lastname: updatedCustomer.lastname,
                email: updatedCustomer.email,
                gender: updatedCustomer.gender,
              },
              status: "pending",
              attempts: 0,

              createdAt: now,

              updatedAt: now,
            });
          }
        }
      };
    },
  );

  return updatedCustomer;
}

/*
|--------------------------------------------------------------------------
| Delete Customer
|--------------------------------------------------------------------------
*/

async function deleteCustomer(id) {
  const customer = await getCustomer(id);

  if (!customer) {
    throw new Error("Customer not found.");
  }

  const now = Date.now();

  await dbTransaction(
    ["customers", "syncQueue"],
    "readwrite",
    (transaction) => {
      const customers = transaction.objectStore("customers");

      const queue = transaction.objectStore("syncQueue");

      const index = queue.index("customerId");

      const request = index.openCursor(IDBKeyRange.only(id));

      request.onsuccess = () => {
        const cursor = request.result;

        if (cursor) {
          cursor.delete();
          cursor.continue();
        } else {
          // Delete from server only if already synchronized.
          if (customer.serverId !== null) {
            queue.add({
              customerId: id,
              action: "delete",
              serverId: customer.serverId,
              status: "pending",
              attempts: 0,
              createdAt: now,
              updatedAt: now,
            });
          }

          customers.delete(id);
        }
      };
    },
  );

  return true;
}

/*
|--------------------------------------------------------------------------
| Get Pending Synchronization Operations
|--------------------------------------------------------------------------
*/

function getPendingSync() {
  return new Promise((resolve, reject) => {
    const transaction = getDB().transaction("syncQueue", "readonly");

    const request = transaction
      .objectStore("syncQueue")
      .index("status")
      .getAll("pending");

    request.onsuccess = () => {
      resolve(request.result);
    };

    request.onerror = () => {
      reject(request.error);
    };
  });
}

/*
|--------------------------------------------------------------------------
| Mark Customer As Synchronized
|--------------------------------------------------------------------------
*/

async function markCustomerSynced(localId, serverId) {
  const customer = await getCustomer(localId);

  if (!customer) {
    return false;
  }

  await dbTransaction(
    ["customers", "syncQueue"],
    "readwrite",
    (transaction) => {
      const customers = transaction.objectStore("customers");

      const queue = transaction.objectStore("syncQueue");

      customer.serverId = serverId;
      customer.syncStatus = "synced";

      customers.put(customer);

      const request = queue
        .index("customerId")
        .openCursor(IDBKeyRange.only(localId));

      request.onsuccess = () => {
        const cursor = request.result;

        if (cursor) {
          cursor.delete();
          cursor.continue();
        }
      };
    },
  );

  return true;
}

/*
|--------------------------------------------------------------------------
| Remove Synchronization Operation
|--------------------------------------------------------------------------
*/

function removeSyncOperation(operationId) {
  return dbTransaction(["syncQueue"], "readwrite", (transaction) => {
    transaction.objectStore("syncQueue").delete(operationId);
  });
}

/*
|--------------------------------------------------------------------------
| Settings
|--------------------------------------------------------------------------
*/

function setDBSetting(key, value) {
  return dbTransaction(["settings"], "readwrite", (transaction) => {
    transaction.objectStore("settings").put({
      key: key,

      value: value,
    });
  });
}

function getDBSetting(key) {
  return new Promise((resolve, reject) => {
    const transaction = getDB().transaction("settings", "readonly");

    const request = transaction.objectStore("settings").get(key);

    request.onsuccess = () => {
      resolve(request.result ? request.result.value : null);
    };

    request.onerror = () => {
      reject(request.error);
    };
  });
}

/*
|--------------------------------------------------------------------------
| Clear Local Database Records
|--------------------------------------------------------------------------
*/

function clearCustomers() {
  return dbTransaction(["customers"], "readwrite", (transaction) => {
    transaction.objectStore("customers").clear();
  });
}

/*
|--------------------------------------------------------------------------
| Merge Initial Customers (MySQL -> IndexedDB)
|--------------------------------------------------------------------------
*/
/*
function mergeInitialCustomers(serverCustomers) {
  return new Promise((resolve, reject) => {
    const db = getDB();

    const transaction = db.transaction(
      ["customers", "syncQueue", "settings"],
      "readwrite",
    );

    const customersStore = transaction.objectStore("customers");
    const queueStore = transaction.objectStore("syncQueue");
    const settingsStore = transaction.objectStore("settings");

    const localRequest = customersStore.getAll();
    const queueRequest = queueStore.getAll();

    let processed = false;
    let added = 0;
    let updated = 0;
    let preserved = 0;

    function merge() {
      if (processed || !localRequest.result || !queueRequest.result) {
        return;
      }

      processed = true;

      const localCustomers = localRequest.result;
      const queue = queueRequest.result;

      const pendingCustomerIds = new Set(
        queue.map((operation) => operation.customerId),
      );

      serverCustomers.forEach((serverCustomer) => {
        const existing = localCustomers.find(
          (customer) =>
            customer.serverId != null &&
            String(customer.serverId) === String(serverCustomer.id),
        );

        // Never overwrite a customer with pending local changes.
        if (
          existing &&
          (existing.syncStatus === "pending" ||
            pendingCustomerIds.has(existing.id))
        ) {
          preserved++;
          return;
        }

        if (existing) {
          customersStore.put({
            ...existing,

            firstname: serverCustomer.firstname,
            lastname: serverCustomer.lastname,
            email: serverCustomer.email,
            gender: serverCustomer.gender,

            serverId: serverCustomer.id,

            syncStatus: "synced",

            serverUpdatedAt: Date.now(),
          });

          updated++;
        } else {
          customersStore.add({
            id: generateLocalId(),

            serverId: serverCustomer.id,

            firstname: serverCustomer.firstname,
            lastname: serverCustomer.lastname,
            email: serverCustomer.email,
            gender: serverCustomer.gender,

            syncStatus: "synced",

            createdAt: Date.now(),
            updatedAt: Date.now(),
          });

          added++;
        }
      });

      // Save initial synchronization metadata.
      settingsStore.put({
        key: "initialSyncCompleted",
        value: true,
      });

      settingsStore.put({
        key: "lastInitialSync",
        value: Date.now(),
      });
    }

    localRequest.onsuccess = merge;
    queueRequest.onsuccess = merge;

    transaction.oncomplete = () => {
      resolve({
        success: true,
        added,
        updated,
        preserved,
      });
    };

    transaction.onerror = () => {
      reject(transaction.error);
    };

    transaction.onabort = () => {
      reject(transaction.error || new Error("Initial customer merge failed."));
    };
  });
}
*/

/*
|--------------------------------------------------------------------------
| Merge Initial Customers (MySQL -> IndexedDB)
|--------------------------------------------------------------------------
*/

function mergeInitialCustomers(serverCustomers) {
  return new Promise((resolve, reject) => {
    if (!Array.isArray(serverCustomers)) {
      reject(new Error("Invalid server customer data."));
      return;
    }

    const db = getDB();

    const transaction = db.transaction(
      ["customers", "syncQueue", "settings"],
      "readwrite",
    );

    const customersStore = transaction.objectStore("customers");

    const queueStore = transaction.objectStore("syncQueue");

    const settingsStore = transaction.objectStore("settings");

    // Start both requests.
    const localRequest = customersStore.getAll();

    const queueRequest = queueStore.getAll();

    // Track request completion independently.
    let localReady = false;
    let queueReady = false;
    let processed = false;

    let added = 0;
    let updated = 0;
    let preserved = 0;

    // Process data only after BOTH requests finish.
    function merge() {
      if (processed || !localReady || !queueReady) {
        return;
      }

      processed = true;

      const localCustomers = localRequest.result;

      const queue = queueRequest.result;

      // Identify customers with pending operations.
      const pendingCustomerIds = new Set(
        queue
          .filter((operation) => operation.status === "pending")
          .map((operation) => operation.customerId),
      );

      // Merge server customers.
      for (const serverCustomer of serverCustomers) {
        const existing = localCustomers.find(
          (customer) =>
            customer.serverId != null &&
            String(customer.serverId) === String(serverCustomer.id),
        );

        // Preserve pending local modifications.
        if (
          existing &&
          (existing.syncStatus === "pending" ||
            pendingCustomerIds.has(existing.id))
        ) {
          preserved++;

          continue;
        }

        if (existing) {
          // Update existing local customer.
          customersStore.put({
            ...existing,

            firstname: serverCustomer.firstname,

            lastname: serverCustomer.lastname,

            email: serverCustomer.email,

            gender: serverCustomer.gender,

            serverId: serverCustomer.id,

            syncStatus: "synced",

            serverUpdatedAt: Date.now(),
          });

          updated++;
        } else {
          // Insert new server customer.
          customersStore.add({
            id: generateLocalId(),

            serverId: serverCustomer.id,

            firstname: serverCustomer.firstname,

            lastname: serverCustomer.lastname,

            email: serverCustomer.email,

            gender: serverCustomer.gender,

            syncStatus: "synced",

            createdAt: Date.now(),

            updatedAt: Date.now(),
          });

          added++;
        }
      }

      // Save synchronization metadata.
      settingsStore.put({
        key: "initialSyncCompleted",

        value: true,
      });

      settingsStore.put({
        key: "lastInitialSync",

        value: Date.now(),
      });
    }

    // First request completed.
    localRequest.onsuccess = () => {
      localReady = true;

      merge();
    };

    // Second request completed.
    queueRequest.onsuccess = () => {
      queueReady = true;

      merge();
    };

    // Transaction completed successfully.
    transaction.oncomplete = () => {
      resolve({
        success: true,

        added,

        updated,

        preserved,

        total: serverCustomers.length,
      });
    };

    transaction.onerror = () => {
      reject(
        transaction.error ||
          new Error("Initial synchronization transaction failed."),
      );
    };

    transaction.onabort = () => {
      reject(
        transaction.error ||
          new Error("Initial synchronization transaction aborted."),
      );
    };
  });
}

/*
|--------------------------------------------------------------------------
| Database Initialization
|--------------------------------------------------------------------------
*/

// Initialize when this script is loaded.
const cmsDBReady = initDB();
