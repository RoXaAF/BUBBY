const form = document.querySelector('form');
const address = document.querySelector('#address');
const feedback = document.querySelector('#feedback');

form.addEventListener('submit', event => {
  event.preventDefault();
  const input = address.value.trim();
  try {
    const url = new URL(/^[a-z][a-z\d+.-]*:/i.test(input) ? input : 'https://' + input);
    if (!['http:', 'https:'].includes(url.protocol) || !url.hostname.includes('.')) throw new Error();
    location.assign(url.href);
  } catch {
    feedback.textContent = 'Enter an HTTP or HTTPS website address.';
  }
});
