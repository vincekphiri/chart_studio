<?php
namespace ChartStudio\ChartStudioExternalModule;

/**
 * An error whose message is safe and useful to show to the person using the dashboard.
 * Any other exception is logged and replaced with a generic message.
 */
class UserFacingException extends \Exception
{
}

/** Raised when a dashboard was saved by someone else after the current user started editing it. */
class ConflictException extends UserFacingException
{
}
