/*
|--------------------------------------------------------------------------
| CMS Offline Application
|--------------------------------------------------------------------------
| Requires: offline-db.js
|--------------------------------------------------------------------------
*/

const OfflineApp = (() => {
  "use strict";

  const app = document.getElementById("app");

  let currentPage = "customers";

  /*
    |--------------------------------------------------------------------------
    | Helpers
    |--------------------------------------------------------------------------
    */

  function escapeHTML(value) {
    return String(value ?? "").replace(
      /[&<>"']/g,
      (character) =>
        ({
          "&": "&amp;",
          "<": "&lt;",
          ">": "&gt;",
          '"': "&quot;",
          "'": "&#039;",
        })[character],
    );
  }

  function getRoute() {
    return window.location.hash.replace(/^#\/?/, "").split("/").filter(Boolean);
  }

  function navigate(route) {
    window.location.hash = route;
  }

  function updateConnectionStatus() {
    const status = document.getElementById("connectionStatus");

    if (!status) return;

    status.textContent = navigator.onLine ? "Online" : "Offline";

    status.className = navigator.onLine
      ? "badge bg-success"
      : "badge bg-danger";
  }

  function pageHeader(title, back = true) {
    return `
            <div class="d-flex justify-content-between align-items-center mb-4">

                <h3>${escapeHTML(title)}</h3>

                ${
                  back
                    ? `
                    <button class="btn btn-secondary"
                            onclick="OfflineApp.navigate('customers')">
                        Back
                    </button>
                `
                    : ""
                }

            </div>
        `;
  }

  function showError(error) {
    alert(error.message || "Something went wrong.");
  }

  /*
    |--------------------------------------------------------------------------
    | Customer List
    |--------------------------------------------------------------------------
    */

  async function renderCustomers() {
    currentPage = "customers";

    const customers = await getAllCustomers();

    customers.sort((a, b) => b.createdAt - a.createdAt);

    app.innerHTML = `

            ${pageHeader("Customers Management", false)}

            <div class="mb-3">

                <button class="btn btn-primary"
                        onclick="OfflineApp.navigate('create')">

                    Add Customer

                </button>

            </div>

            <div class="table-responsive">

                <table class="table table-striped table-hover">

                    <thead>

                        <tr>
                            <th>ID</th>
                            <th>First Name</th>
                            <th>Last Name</th>
                            <th>Email</th>
                            <th>Gender</th>
                            <th>Actions</th>
                        </tr>

                    </thead>

                    <tbody>

                        ${
                          customers.length === 0
                            ? `
                            <tr>
                                <td colspan="6" class="text-center py-4">
                                    No customers found.
                                </td>
                            </tr>
                        `
                            : customers
                                .map(
                                  (customer) => `

                            <tr>

                                <td>${escapeHTML(customer.serverId ?? "Local")}</td>

                                <td>${escapeHTML(customer.firstname)}</td>

                                <td>${escapeHTML(customer.lastname)}</td>

                                <td>${escapeHTML(customer.email)}</td>

                                <td>${customer.gender === "m" ? "Male" : "Female"}</td>

                                <td class="text-nowrap">

                                    <button class="btn btn-info btn-sm"
                                            onclick="OfflineApp.navigate('show/${encodeURIComponent(customer.id)}')">
                                        View
                                    </button>

                                    <button class="btn btn-warning btn-sm"
                                            onclick="OfflineApp.navigate('edit/${encodeURIComponent(customer.id)}')">
                                        Edit
                                    </button>

                                    <button class="btn btn-danger btn-sm"
                                            data-delete-id="${escapeHTML(customer.id)}">
                                        Delete
                                    </button>

                                </td>

                            </tr>

                        `,
                                )
                                .join("")
                        }

                    </tbody>

                </table>

            </div>

            <div class="text-muted small">
                Total customers: ${customers.length}
            </div>

        `;
  }

  /*
    |--------------------------------------------------------------------------
    | Customer Form
    |--------------------------------------------------------------------------
    */

  function renderCustomerForm(title, customer = {}) {
    app.innerHTML = `

            ${pageHeader(title)}

            <form id="customerForm">

                <div class="mb-3">

                    <label class="form-label">First Name</label>

                    <input type="text"
                           name="firstname"
                           class="form-control"
                           value="${escapeHTML(customer.firstname)}"
                           required>

                </div>

                <div class="mb-3">

                    <label class="form-label">Last Name</label>

                    <input type="text"
                           name="lastname"
                           class="form-control"
                           value="${escapeHTML(customer.lastname)}"
                           required>

                </div>

                <div class="mb-3">

                    <label class="form-label">Email</label>

                    <input type="email"
                           name="email"
                           class="form-control"
                           value="${escapeHTML(customer.email)}"
                           required>

                </div>

                <div class="mb-3">

                    <label class="form-label">Gender</label>

                    <select name="gender"
                            class="form-select"
                            required>

                        <option value="">Select Gender</option>

                        <option value="m" ${customer.gender === "m" ? "selected" : ""}>
                            Male
                        </option>

                        <option value="f" ${customer.gender === "f" ? "selected" : ""}>
                            Female
                        </option>

                    </select>

                </div>

                <button type="submit" class="btn btn-primary">
                    Save
                </button>

                <button type="button"
                        class="btn btn-secondary"
                        onclick="OfflineApp.navigate('customers')">
                    Cancel
                </button>

            </form>

        `;

    document
      .getElementById("customerForm")
      .addEventListener("submit", async (event) => {
        event.preventDefault();

        const form = event.currentTarget;

        if (!form.reportValidity()) return;

        const formData = new FormData(form);

        const data = {
          firstname: formData.get("firstname").trim(),
          lastname: formData.get("lastname").trim(),
          email: formData.get("email").trim(),
          gender: formData.get("gender"),
        };

        try {
          if (customer.id) {
            await updateCustomer(customer.id, data);

            triggerSync();

            alert("Customer updated successfully.");
          } else {
            await addCustomer(data);

            triggerSync();

            alert("Customer created successfully.");
          }

          navigate("customers");
        } catch (error) {
          showError(error);
        }
      });
  }

  /*
    |--------------------------------------------------------------------------
    | Create Customer
    |--------------------------------------------------------------------------
    */

  async function renderCreate() {
    currentPage = "create";

    renderCustomerForm("Create Customer");
  }

  /*
    |--------------------------------------------------------------------------
    | Edit Customer
    |--------------------------------------------------------------------------
    */

  async function renderEdit(id) {
    currentPage = "edit";

    const customer = await getCustomer(decodeURIComponent(id));

    if (!customer) {
      alert("Customer not found.");

      navigate("customers");

      return;
    }

    renderCustomerForm("Edit Customer", customer);
  }

  /*
    |--------------------------------------------------------------------------
    | Show Customer
    |--------------------------------------------------------------------------
    */

  async function renderShow(id) {
    currentPage = "show";

    const customer = await getCustomer(decodeURIComponent(id));

    if (!customer) {
      alert("Customer not found.");

      navigate("customers");

      return;
    }

    app.innerHTML = `

            ${pageHeader("Customer Details")}

            <div class="card">

                <div class="card-body">

                    <p><strong>ID:</strong>
                        ${escapeHTML(customer.serverId ?? "Not synchronized")}
                    </p>

                    <p><strong>First Name:</strong>
                        ${escapeHTML(customer.firstname)}
                    </p>

                    <p><strong>Last Name:</strong>
                        ${escapeHTML(customer.lastname)}
                    </p>

                    <p><strong>Email:</strong>
                        ${escapeHTML(customer.email)}
                    </p>

                    <p><strong>Gender:</strong>
                        ${customer.gender === "m" ? "Male" : "Female"}
                    </p>

                    <p>
                        <strong>Sync Status:</strong>
                        ${escapeHTML(customer.syncStatus)}
                    </p>

                    <button class="btn btn-warning"
                            onclick="OfflineApp.navigate('edit/${encodeURIComponent(customer.id)}')">
                        Edit
                    </button>

                </div>

            </div>

        `;
  }

  /*
    |--------------------------------------------------------------------------
    | Delete Customer
    |--------------------------------------------------------------------------
    */

  async function deleteCustomerRecord(id) {
    if (!confirm("Are you sure you want to delete this customer?")) {
      return;
    }

    try {
      await deleteCustomer(id);

      triggerSync();

      alert("Customer deleted successfully.");

      await renderCustomers();
    } catch (error) {
      showError(error);
    }
  }

  /*
    |--------------------------------------------------------------------------
    | Register Events
    |--------------------------------------------------------------------------
    */

  function registerEvents() {
    document.addEventListener("click", (event) => {
      const button = event.target.closest("[data-delete-id]");

      if (!button) return;

      deleteCustomerRecord(button.dataset.deleteId);
    });

    window.addEventListener("online", updateConnectionStatus);

    window.addEventListener("offline", updateConnectionStatus);

    window.addEventListener("hashchange", render);
  }

  /*
    |--------------------------------------------------------------------------
    | Router
    |--------------------------------------------------------------------------
    */

  async function render() {
    await cmsDBReady;

    const route = getRoute();

    try {
      if (route.length === 0 || route[0] === "customers") {
        await renderCustomers();
      } else if (route[0] === "create") {
        await renderCreate();
      } else if (route[0] === "edit" && route[1]) {
        await renderEdit(route[1]);
      } else if (route[0] === "show" && route[1]) {
        await renderShow(route[1]);
      } else {
        navigate("customers");
      }
    } catch (error) {
      console.error("Page rendering failed:", error);

      app.innerHTML = `
                <div class="alert alert-danger">
                    Unable to load this page: ${escapeHTML(error.message)}
                </div>
            `;
    }
  }

  /*
    |--------------------------------------------------------------------------
    | Initialization
    |--------------------------------------------------------------------------
    */

  //   async function init() {
  //     await cmsDBReady;

  //     if (!app) {
  //       console.error("Missing #app application container.");

  //       return;
  //     }

  //     registerEvents();

  //     updateConnectionStatus();

  //     if (!location.hash) {
  //       navigate("customers");
  //     } else {
  //       await render();
  //     }

  //     console.log("CMS Offline Application initialized.");
  //   }

  async function init() {
    // Wait for IndexedDB.
    await cmsDBReady;

    // Wait for initial synchronization, if available.
    if (window.CMSSyncReady && navigator.onLine) {
      await window.CMSSyncReady;
    }

    registerEvents();

    if (!location.hash) {
      navigate("customers");
    } else {
      await render();
    }

    updateConnectionStatus();

    console.log("CMS Offline Application initialized.");
  }

  async function triggerSync() {
    if (!navigator.onLine) {
      return;
    }

    if (window.CMSSync) {
      try {
        const result = await window.CMSSync.syncNow();

        console.log("Automatic synchronization:", result);
      } catch (error) {
        console.error("Automatic synchronization failed:", error);
      }
    }
  }

  return {
    init,

    render,

    navigate,

    renderCustomers,

    deleteCustomerRecord,
  };
})();

document.addEventListener("DOMContentLoaded", () => {
  OfflineApp.init().catch(console.error);
});
