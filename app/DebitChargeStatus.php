<?php

namespace App;

enum DebitChargeStatus: string
{
    case Pending = 'pending';
    case Success = 'success';
    case Failed = 'failed';
    case Reversed = 'reversed';
}
