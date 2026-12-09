/** Called when a token is cancelled. `CancellationToken` always passes a string, empty if no reason was given. */
export type CancellationCallback = (reason?: string) => void;
