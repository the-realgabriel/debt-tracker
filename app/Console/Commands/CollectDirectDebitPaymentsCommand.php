<?php

namespace App\Console\Commands;

use App\Services\Paystack\DirectDebitService;
use App\Services\Paystack\PaystackClient;
use Illuminate\Console\Command;

class CollectDirectDebitPaymentsCommand extends Command
{
    /**
     * The name and signature of the console command.
     *
     * @var string
     */
    protected $signature = 'direct-debit:collect {--queue : Queue scheduled charges on Paystack}';

    /**
     * The console command description.
     *
     * @var string
     */
    protected $description = 'Collect due automatic payments through active Paystack Direct Debit mandates';

    public function handle(PaystackClient $paystack, DirectDebitService $directDebit): int
    {
        if (! $paystack->isConfigured()) {
            $this->warn('Paystack secret key is not configured. Skipping Direct Debit collection.');

            return self::SUCCESS;
        }

        $summary = $directDebit->collectDueAutomaticPayments((bool) $this->option('queue'));

        $this->info(sprintf(
            'Direct debit run complete: %d charged, %d pending, %d failed, %d skipped.',
            $summary['charged'],
            $summary['pending'],
            $summary['failed'],
            $summary['skipped'],
        ));

        return self::SUCCESS;
    }
}
