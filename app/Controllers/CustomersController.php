<?php

namespace App\Controllers;

use App\Controllers\BaseController;

class CustomersController extends BaseController
{
    public function index()
    {
        $model = new \App\Models\CustomersModel();

        $data['customers'] = $model->findAll();

        return view('customers/index', $data);
    }

    // create
    public function create()
    {
        return view('customers/create');
    }

    // store
    public function store()
    {
        // Handle form submission and data storage
        $model = new \App\Models\CustomersModel();
        $model->insert($this->request->getPost());
        return redirect()->to('customers');
    }

    // show
    public function show($id)
    {
        $data['customer'] = (new \App\Models\CustomersModel())->find($id);
        return view('customers/show', $data);
    }

    // edit
    public function edit($id)
    {
        $model = new \App\Models\CustomersModel();
        $data['customer'] = $model->find($id);
        return view('customers/edit', $data);
    }

    // update
    public function update($id)
    {
        // Handle form submission and data update
        $model = new \App\Models\CustomersModel();
        $model->update($id, $this->request->getPost());
        return redirect()->to('customers');
    }

    // delete
    public function delete($id)
    {
        // Handle data deletion
        $model = new \App\Models\CustomersModel();
        $model->delete($id);
        return redirect()->to('customers');
    }
}
