<?php

namespace App\Controllers;

use App\Controllers\BaseController;

class OfflineController extends BaseController
{
    public function index()
    {
        $model = new \App\Models\CustomersModel();
        $data['customers'] = $model->findAll();
        return view('offline/index', $data);
    }

    // create
    public function create()
    {
        return view('offline/create');
    }

    // store
    public function store()
    {
        // Handle form submission and data storage
        $model = new \App\Models\CustomersModel();
        $model->insert($this->request->getPost());
        return redirect()->to('offline');
    }

    // show
    // public function show($id)
    // {
    //     $data['customer'] = (new \App\Models\CustomersModel())->find($id);
    //     return view('offline/show', $data);
    // }
    // // edit
    // public function edit($id)
    // {
    //     $model = new \App\Models\CustomersModel();
    //     $data['customer'] = $model->find($id);
    //     return view('offline/edit', $data);
    // }

    public function show($id)
    {
        return view('offline/show', [
            'customer' => [
                'id' => '',
                'firstname' => '',
                'lastname' => '',
                'email' => '',
                'gender' => ''
            ]
        ]);
    }
    public function edit($id)
    {
        return view('offline/edit', [
            'customer' => [
                'id' => '',
                'firstname' => '',
                'lastname' => '',
                'email' => '',
                'gender' => ''
            ]
        ]);
    }

    // update
    public function update($id)
    {
        // Handle form submission and data update
        $model = new \App\Models\CustomersModel();
        $model->update($id, $this->request->getPost());
        return redirect()->to('offline');
    }

    // delete
    public function delete($id)
    {
        // Handle data deletion
        $model = new \App\Models\CustomersModel();
        $model->delete($id);
        return redirect()->to('offline');
    }

    // sync

    /*
    |--------------------------------------------------------------------------
    | Synchronize Offline Customers
    |--------------------------------------------------------------------------
    */

    public function sync()
    {
        $db = \Config\Database::connect();

        $model = new \App\Models\CustomersModel();

        $payload = $this->request->getJSON(true);

        if (
            !is_array($payload) ||
            !isset($payload['operations']) ||
            !is_array($payload['operations'])
        ) {
            return $this->response
                ->setStatusCode(400)
                ->setJSON([
                    'success' => false,
                    'message' => 'Invalid synchronization request.'
                ]);
        }

        $operations = $payload['operations'];

        // Limit the number of operations per request.
        if (count($operations) > 20) {
            return $this->response
                ->setStatusCode(400)
                ->setJSON([
                    'success' => false,
                    'message' => 'Maximum 20 operations per request.'
                ]);
        }

        $results = [];

        foreach ($operations as $operation) {

            $operationId = $operation['id'] ?? null;
            $customerId = $operation['customerId'] ?? null;
            $action = $operation['action'] ?? null;

            if (
                $operationId === null ||
                !is_scalar($operationId) ||
                !is_string($customerId) ||
                !preg_match('/^[a-zA-Z0-9_-]{1,100}$/', $customerId) ||
                !in_array($action, ['create', 'update', 'delete'], true)
            ) {
                $results[] = [
                    'id' => $operationId,
                    'success' => false,
                    'message' => 'Invalid operation data.'
                ];

                continue;
            }

            // Unique key for duplicate-request protection.
            $operationKey = $customerId . ':' . $operationId;

            try {

                $db->transBegin();

                /*
                |--------------------------------------------------------------------------
                | Check whether this operation was already processed
                |--------------------------------------------------------------------------
                */

                $existing = $db->table('sync_operations')
                    ->where('operation_key', $operationKey)
                    ->get()
                    ->getRowArray();

                if ($existing) {

                    $cachedResult = json_decode(
                        $existing['response_json'],
                        true
                    );

                    $db->transCommit();

                    $results[] = $cachedResult;

                    continue;
                }

                $serverId = null;

                /*
                |--------------------------------------------------------------------------
                | CREATE
                |--------------------------------------------------------------------------
                */

                if ($action === 'create') {

                    $data = $operation['data'] ?? [];

                    $validation = \Config\Services::validation();

                    $validation->reset();

                    $validation->setRules([
                        'firstname' => 'required|min_length[2]|max_length[100]',
                        'lastname' => 'required|min_length[2]|max_length[100]',
                        'email' => 'required|valid_email|max_length[150]',
                        'gender' => 'required|in_list[m,f]'
                    ]);

                    if (!$validation->run($data)) {

                        throw new \RuntimeException(
                            json_encode($validation->getErrors())
                        );

                    }

                    $insertData = [
                        'firstname' => trim($data['firstname']),
                        'lastname' => trim($data['lastname']),
                        'email' => trim($data['email']),
                        'gender' => $data['gender']
                    ];

                    $model->insert($insertData);

                    $serverId = $model->getInsertID();

                    if (!$serverId) {
                        throw new \RuntimeException(
                            'Customer creation failed.'
                        );
                    }

                }

                /*
                |--------------------------------------------------------------------------
                | UPDATE
                |--------------------------------------------------------------------------
                */ elseif ($action === 'update') {

                    $serverId = filter_var(
                        $operation['serverId'] ?? null,
                        FILTER_VALIDATE_INT
                    );

                    if (!$serverId || $serverId < 1) {
                        throw new \RuntimeException(
                            'Invalid server customer ID.'
                        );
                    }

                    $customer = $model->find($serverId);

                    if (!$customer) {
                        throw new \RuntimeException(
                            'Customer not found.'
                        );
                    }

                    $data = $operation['data'] ?? [];

                    $validation = \Config\Services::validation();

                    $validation->reset();

                    $validation->setRules([
                        'firstname' => 'required|min_length[2]|max_length[100]',
                        'lastname' => 'required|min_length[2]|max_length[100]',
                        'email' => 'required|valid_email|max_length[150]',
                        'gender' => 'required|in_list[m,f]'
                    ]);

                    if (!$validation->run($data)) {

                        throw new \RuntimeException(
                            json_encode($validation->getErrors())
                        );

                    }

                    $updateData = [
                        'firstname' => trim($data['firstname']),
                        'lastname' => trim($data['lastname']),
                        'email' => trim($data['email']),
                        'gender' => $data['gender']
                    ];

                    $model->update($serverId, $updateData);

                }

                /*
                |--------------------------------------------------------------------------
                | DELETE
                |--------------------------------------------------------------------------
                */ elseif ($action === 'delete') {

                    $serverId = filter_var(
                        $operation['serverId'] ?? null,
                        FILTER_VALIDATE_INT
                    );

                    if (!$serverId || $serverId < 1) {
                        throw new \RuntimeException(
                            'Invalid server customer ID.'
                        );
                    }

                    // Deleting an already deleted customer is acceptable.
                    if ($model->find($serverId)) {

                        $model->delete($serverId);

                    }

                }

                /*
                |--------------------------------------------------------------------------
                | Save successful operation for idempotency
                |--------------------------------------------------------------------------
                */

                $operationResult = [
                    'id' => $operationId,
                    'success' => true,
                    'action' => $action,
                    'customerId' => $customerId
                ];

                if ($action === 'create') {

                    $operationResult['serverId'] = $serverId;

                }

                if ($action === 'update' || $action === 'delete') {

                    $operationResult['serverId'] = $serverId;

                }

                $db->table('sync_operations')->insert([
                    'operation_key' => $operationKey,
                    'response_json' => json_encode($operationResult),
                    'created_at' => date('Y-m-d H:i:s')
                ]);

                if ($db->transStatus() === false) {

                    throw new \RuntimeException(
                        'Database transaction failed.'
                    );

                }

                $db->transCommit();

                $results[] = $operationResult;

            } catch (\Throwable $e) {

                $db->transRollback();

                log_message(
                    'error',
                    'Customer synchronization failed: ' . $e->getMessage()
                );

                $results[] = [
                    'id' => $operationId,
                    'success' => false,
                    'action' => $action,
                    'customerId' => $customerId,
                    'message' => 'Operation could not be synchronized.'
                ];

            }

        }

        return $this->response->setJSON([
            'success' => true,
            'results' => $results
        ]);
    }


    /*
    |--------------------------------------------------------------------------
    | Initial Synchronization (MySQL -> IndexedDB)
    |--------------------------------------------------------------------------
    */

    public function initialSync()
    {
        try {

            $model = new \App\Models\CustomersModel();

            // Get all customers from MySQL.
            $customers = $model
                ->orderBy('id', 'ASC')
                ->findAll();

            return $this->response->setJSON([

                'success' => true,

                'count' => \count($customers),

                'customers' => $customers,

                'lastSync' => date('Y-m-d H:i:s')

            ]);

        } catch (\Throwable $e) {

            log_message(
                'error',
                'Initial customer synchronization failed: ' . $e->getMessage()
            );

            return $this->response
                ->setStatusCode(500)
                ->setJSON([

                    'success' => false,

                    'message' => 'Unable to retrieve customers.'

                ]);

        }
    }
}
