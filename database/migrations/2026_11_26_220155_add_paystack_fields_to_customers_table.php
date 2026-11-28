<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        Schema::table('customers', function (Blueprint $table): void {
            $table->string('email')->nullable()->after('name');
            $table->unsignedBigInteger('paystack_customer_id')->nullable()->after('phone');
            $table->string('paystack_customer_code')->nullable()->after('paystack_customer_id');
            $table->string('address_street')->nullable()->after('paystack_customer_code');
            $table->string('address_city')->nullable()->after('address_street');
            $table->string('address_state')->nullable()->after('address_city');

            $table->index('email');
            $table->index('paystack_customer_code');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('customers', function (Blueprint $table): void {
            $table->dropIndex(['email']);
            $table->dropIndex(['paystack_customer_code']);
            $table->dropColumn([
                'email',
                'paystack_customer_id',
                'paystack_customer_code',
                'address_street',
                'address_city',
                'address_state',
            ]);
        });
    }
};
