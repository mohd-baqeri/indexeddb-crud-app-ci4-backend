<?= $this->extend('layouts/mainLayout') ?>

<?= $this->section('content') ?>

<!-- edit -->
<div class="row">
    <div class="col">
        <h1>Edit Customer</h1>
        <form action="<?= site_url('customers/update/' . $customer['id']) ?>" method="post">
            <div class="mb-3">
                <label for="firstname" class="form-label">First Name</label>
                <input type="text" class="form-control" id="firstname" name="firstname" value="<?= esc($customer['firstname']) ?>" required>
            </div>
            <div class="mb-3">
                <label for="lastname" class="form-label">Last Name</label>
                <input type="text" class="form-control" id="lastname" name="lastname" value="<?= esc($customer['lastname']) ?>" required>
            </div>
            <div class="mb-3">
                <label for="email" class="form-label">Email</label>
                <input type="email" class="form-control" id="email" name="email" value="<?= esc($customer['email']) ?>" required>
            </div>
            <div class="mb-3">
                <label for="gender" class="form-label">Gender</label>
                <select class="form-select" id="gender" name="gender" required>
                    <option value="">Select Gender</option>
                    <option value="m" <?= $customer['gender'] == 'm' ? 'selected' : '' ?>>Male</option>
                    <option value="f" <?= $customer['gender'] == 'f' ? 'selected' : '' ?>>Female</option>
                </select>
            </div>
            <button type="submit" class="btn btn-primary">Update</button>
        </form>
    </div>
</div>

<?= $this->endSection() ?>