/*
 * Adds support for live reload in development mode
 */

console.log('*** HERE');
console.log(location.host);

export const ws = new WebSocket('ws://localhost:35729/reload');
ws.addEventListener('message', (event: MessageEvent<string>) => {
    if (event.data === 'reload') {
        location.reload();
    }
});
