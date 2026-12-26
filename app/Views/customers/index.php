<?= $this->extend('layouts/mainLayout') ?>

<?= $this->section('content') ?>
<div class="row">
    <div class="col">
        <h1>Customers List</h1>
        <a href="<?= site_url('customers/create') ?>" class="btn btn-primary mb-3">Add Customer</a>
        <a href="<?= base_url('offline-app.html') ?>" class="btn btn-success mb-3">
            Open Offline Application
        </a>
        <table class="table table-striped">
            <thead>
                <tr>
                    <th>ID</th>
                    <th>FirstName</th>
                    <th>LastName</th>
                    <th>Email</th>
                    <th>Gender</th>
                    <th>Actions</th>
                </tr>
            </thead>
            <tbody>
                <?php foreach ($customers as $customer): ?>
                    <tr>
                        <td><?= esc($customer['id']) ?></td>
                        <td><?= esc($customer['firstname']) ?></td>
                        <td><?= esc($customer['lastname']) ?></td>
                        <td><?= esc($customer['email']) ?></td>
                        <td><?= esc($customer['gender']) ?></td>
                        <td>
                            <a href="<?= site_url('customers/show/' . $customer['id']) ?>"
                                class="btn btn-info btn-sm">View</a>
                            <a href="<?= site_url('customers/edit/' . $customer['id']) ?>"
                                class="btn btn-warning btn-sm">Edit</a>
                            <form action="<?= site_url('customers/delete/' . $customer['id']) ?>" method="post"
                                class="d-inline">
                                <input type="hidden" name="_method" value="DELETE">
                                <button type="submit" class="btn btn-danger btn-sm">Delete</button>
                            </form>
                        </td>
                    </tr>
                <?php endforeach; ?>
            </tbody>
        </table>
    </div>
</div>
<?= $this->endSection() ?>