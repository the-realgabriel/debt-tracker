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
            $table->string('registration_number', 64)->nullable()->after('name');
            $table->string('industry', 120)->nullable()->after('registration_number');
            $table->string('contact_person', 150)->nullable()->after('industry');
            $table->decimal('credit_limit', 14, 2)->nullable()->after('auto_pay_amount');
            $table->unsignedTinyInteger('risk_score')->nullable()->after('credit_limit');
            $table->string('risk_tier', 32)->nullable()->after('risk_score');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('customers', function (Blueprint $table): void {
            $table->dropColumn([
                'registration_number',
                'industry',
                'contact_person',
                'credit_limit',
                'risk_score',
                'risk_tier',
            ]);
        });
    }
};
