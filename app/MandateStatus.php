<?php

namespace App;

enum MandateStatus: string
{
    case Pending = 'pending';
    case Created = 'created';
    case Active = 'active';
    case Revoked = 'revoked';
    case Failed = 'failed';
}
