<?= $this->extend('layouts/mainLayout') ?>

<?= $this->section('content') ?>

<!-- show -->
<div class="row">
    <div class="col">
        <h1>Customer Details</h1>
        <p><strong>ID:</strong> <?= esc($customer['id']) ?></p>
        <p><strong>First Name:</strong> <?= esc($customer['firstname']) ?></p>
        <p><strong>Last Name:</strong> <?= esc($customer['lastname']) ?></p>
        <p><strong>Email:</strong> <?= esc($customer['email']) ?></p>
        <p><strong>Gender:</strong> <?= esc($customer['gender']) ?></p>
        
        <!-- Back -->
        <a href="<?= site_url('offline') ?>" class="btn btn-secondary mt-3">Back to Customers List</a>
    </div>
</div>

<?= $this->endSection() ?>