<?php

namespace App\Http\Controllers;

use App\Http\Resources\UserResource;
use App\Models\User;
use App\Services\Paystack\PaystackClient;
use App\Services\PortfolioContextService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Rules\Password;
use Illuminate\Validation\ValidationException;

class AuthController extends Controller
{
    public function __construct(
        private readonly PaystackClient $paystack,
        private readonly PortfolioContextService $portfolioContext,
    ) {}

    /**
     * Issue a fresh CSRF token and XSRF-TOKEN cookie for the React SPA.
     */
    public function csrfCookie(): JsonResponse
    {
        return response()->json([
            'csrf_token' => csrf_token(),
        ]);
    }

    /**
     * Return the current authentication session, Paystack configuration state, and live portfolio alerts.
     */
    public function session(Request $request): JsonResponse
    {
        $user = $request->user();

        return response()->json([
            'authenticated' => $user !== null,
            'user' => $user ? (new UserResource($user))->resolve($request) : null,
            'csrf_token' => csrf_token(),
            'paystack' => [
                'configured' => $this->paystack->isConfigured(),
            ],
            'nav_context' => $user ? $this->portfolioContext->build() : null,
        ]);
    }

    /**
     * Authenticate an existing user with session cookies.
     */
    public function login(Request $request): JsonResponse
    {
        $credentials = $request->validate([
            'email' => ['required', 'string', 'email'],
            'password' => ['required', 'string'],
        ]);

        if (! Auth::guard('web')->attempt($credentials, $request->boolean('remember'))) {
            throw ValidationException::withMessages([
                'email' => ['The provided credentials do not match our records.'],
            ]);
        }

        $request->session()->regenerate();

        /** @var User $user */
        $user = Auth::guard('web')->user();

        return response()->json([
            'message' => 'Signed in successfully.',
            'user' => (new UserResource($user))->resolve($request),
            'csrf_token' => csrf_token(),
            'paystack' => [
                'configured' => $this->paystack->isConfigured(),
            ],
            'nav_context' => $this->portfolioContext->build(),
        ]);
    }

    /**
     * Create a new user account and sign them in.
     */
    public function register(Request $request): JsonResponse
    {
        $data = $request->validate([
            'name' => ['required', 'string', 'max:255'],
            'email' => ['required', 'string', 'email', 'max:255', Rule::unique(User::class)],
            'password' => ['required', 'string', 'confirmed', Password::defaults()],
        ]);

        $user = User::query()->create([
            'name' => $data['name'],
            'email' => $data['email'],
            'password' => $data['password'],
        ]);

        Auth::guard('web')->login($user);

        $request->session()->regenerate();

        return response()->json([
            'message' => 'Account created.',
            'user' => (new UserResource($user))->resolve($request),
            'csrf_token' => csrf_token(),
            'paystack' => [
                'configured' => $this->paystack->isConfigured(),
            ],
            'nav_context' => $this->portfolioContext->build(),
        ], 201);
    }

    /**
     * Sign the current user out and invalidate the session.
     */
    public function logout(Request $request): JsonResponse
    {
        Auth::guard('web')->logout();

        $request->session()->invalidate();
        $request->session()->regenerateToken();

        return response()->json([
            'message' => 'Signed out.',
            'csrf_token' => csrf_token(),
        ]);
    }
}
