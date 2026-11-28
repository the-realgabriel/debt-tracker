<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class AuthTest extends TestCase
{
    use RefreshDatabase;

    public function test_guests_receive_unauthorized_json_from_protected_api_routes(): void
    {
        $this->getJson(route('api.v1.dashboard'))->assertUnauthorized();
        $this->getJson(route('api.v1.customers.index'))->assertUnauthorized();
        $this->postJson(route('api.v1.transactions.store'))->assertUnauthorized();
        $this->postJson(route('api.v1.auto-pay.run'))->assertUnauthorized();
    }

    public function test_spa_shell_renders_for_client_side_routes(): void
    {
        $this->get(route('login'))
            ->assertOk()
            ->assertSee('<div id="app"></div>', false);

        $this->get(route('register'))
            ->assertOk()
            ->assertSee('<div id="app"></div>', false);

        $this->get(route('dashboard'))
            ->assertOk()
            ->assertSee('<div id="app"></div>', false);

        $this->get('/customers/42')
            ->assertOk()
            ->assertSee('<div id="app"></div>', false);
    }

    public function test_csrf_cookie_and_guest_session_endpoints_return_expected_state(): void
    {
        $this->getJson(route('api.v1.csrf'))
            ->assertOk()
            ->assertJsonStructure(['csrf_token']);

        $this->getJson(route('api.v1.session'))
            ->assertOk()
            ->assertJsonPath('authenticated', false)
            ->assertJsonPath('user', null);
    }

    public function test_user_can_register_and_is_signed_in_via_session(): void
    {
        $response = $this->postJson(route('api.v1.auth.register'), [
            'name' => 'Ada Okafor',
            'email' => 'ada@example.com',
            'password' => 'secret-password',
            'password_confirmation' => 'secret-password',
        ]);

        $response
            ->assertCreated()
            ->assertJsonPath('user.name', 'Ada Okafor')
            ->assertJsonPath('user.email', 'ada@example.com');

        $this->assertAuthenticated();
        $this->assertDatabaseHas('users', [
            'name' => 'Ada Okafor',
            'email' => 'ada@example.com',
        ]);
    }

    public function test_registration_validates_required_fields(): void
    {
        $this->postJson(route('api.v1.auth.register'), [])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['name', 'email', 'password']);
    }

    public function test_registration_rejects_duplicate_email(): void
    {
        User::factory()->create(['email' => 'ada@example.com']);

        $this->postJson(route('api.v1.auth.register'), [
            'name' => 'Another User',
            'email' => 'ada@example.com',
            'password' => 'secret-password',
            'password_confirmation' => 'secret-password',
        ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['email']);

        $this->assertGuest();
    }

    public function test_user_can_sign_in_with_valid_credentials(): void
    {
        $user = User::factory()->create([
            'email' => 'owner@storeledger.test',
            'password' => 'password123',
        ]);

        $response = $this->postJson(route('api.v1.auth.login'), [
            'email' => 'owner@storeledger.test',
            'password' => 'password123',
        ]);

        $response
            ->assertOk()
            ->assertJsonPath('user.id', $user->id)
            ->assertJsonPath('user.email', 'owner@storeledger.test');

        $this->assertAuthenticatedAs($user);

        $this->getJson(route('api.v1.session'))
            ->assertOk()
            ->assertJsonPath('authenticated', true)
            ->assertJsonPath('user.id', $user->id);
    }

    public function test_user_cannot_sign_in_with_invalid_password(): void
    {
        User::factory()->create([
            'email' => 'owner@storeledger.test',
            'password' => 'password123',
        ]);

        $response = $this->postJson(route('api.v1.auth.login'), [
            'email' => 'owner@storeledger.test',
            'password' => 'wrong-password',
        ]);

        $response
            ->assertUnprocessable()
            ->assertJsonValidationErrors([
                'email' => 'The provided credentials do not match our records.',
            ]);

        $this->assertGuest();
    }

    public function test_authenticated_user_can_logout(): void
    {
        $user = User::factory()->create();

        $this->actingAs($user)
            ->postJson(route('api.v1.auth.logout'))
            ->assertOk()
            ->assertJsonPath('message', 'Signed out.');

        $this->assertGuest();
    }

    public function test_login_attempts_are_rate_limited(): void
    {
        User::factory()->create([
            'email' => 'throttled@storeledger.test',
            'password' => 'correct-password',
        ]);

        for ($attempt = 0; $attempt < 5; $attempt++) {
            $this->postJson(route('api.v1.auth.login'), [
                'email' => 'throttled@storeledger.test',
                'password' => 'wrong-password',
            ])->assertUnprocessable();
        }

        $this->postJson(route('api.v1.auth.login'), [
            'email' => 'throttled@storeledger.test',
            'password' => 'wrong-password',
        ])->assertTooManyRequests();
    }
}
