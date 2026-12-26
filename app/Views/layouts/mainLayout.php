<!DOCTYPE html>
<html lang="en" data-bs-theme="light">

<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no">
    <meta name="color-scheme" content="light">
    <meta http-equiv="X-UA-Compatible" content="ie=edge">
    <meta name="theme-color" content="#0a2472">
    <link rel="apple-touch-icon" sizes="192x192" href="<?= base_url('assets/pwa/apple-touch-icon.png') ?>"
        type="image/png">
    <link rel="manifest" href="<?= base_url('manifest.json') ?>">

    <!-- Set Icon for App -->
    <link rel="icon" href="<?= base_url('assets/icon.png') ?>" type="image/png">

    <title>Customers Management System</title>

    <!-- Plugins -->
    <!-- {{-- Bootstrap --}} -->
    <link rel="stylesheet" href="<?= base_url('assets/css/bootstrap.min.css') ?>">
    <!-- CSS Files -->
    <link rel="stylesheet" href="<?= base_url('assets/css/styles.css') ?>">

    <!-- {{-- JS FILES --}} -->
    <script src="<?= base_url('assets/js/bootstrap.bundle.min.js') ?>"></script>
    <script src="<?= base_url('assets/js/jquery-3.7.1.min.js') ?>"></script>
    <!-- {{-- My Own JS File --}} -->
    <script src="<?= base_url('assets/js/general.js') ?>"></script>
</head>

<body data-bs-theme="light" class="bg-body-tertiary">

    <div class="container py-3 mb-2">

        <?php /** @var \CodeIgniter\View\View $this */ ?>
        <?= $this->renderSection('content') ?>

    </div>

    <script>
        if ("serviceWorker" in navigator) {
            window.addEventListener("load", async () => {
                try {
                    const registration = await navigator.serviceWorker.register(
                        "<?= base_url('sw.js') ?>",
                    );

                    console.log("Service Worker registered:", registration.scope);
                } catch (error) {
                    console.error("Service Worker registration failed:", error);
                }
            });
        }
    </script>

    <script>
        window.CMS_BASE_URL = "<?= rtrim(base_url(), '/') ?>";
    </script>
    <script src="<?= base_url('assets/js/offline/offline-db.js') ?>"></script>
    <script src="<?= base_url('assets/js/offline/offline-app.js') ?>"></script>
    <script src="<?= base_url('assets/js/offline/sync.js') ?>"></script>
</body>

</html>