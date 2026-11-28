<?php

namespace App\Http\Controllers;

use Illuminate\Contracts\View\View;

class SpaController extends Controller
{
    /**
     * Render the root Blade shell that boots the standalone React SPA.
     */
    public function __invoke(): View
    {
        return view('app');
    }
}
