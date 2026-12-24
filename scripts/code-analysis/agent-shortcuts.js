// Semgrep fixtures: these are data, never executed or included in the PR source snapshot.
// ruleid: empty-catch
try { work(); } catch (error) {}
// ruleid: empty-catch
try { work(); } catch { /* ignored */ }
// ok: empty-catch
try { work(); } catch (error) { throw error; }

// ruleid: unfinished-implementation
// TODO: finish this implementation
// ruleid: unfinished-implementation
throw new Error('Not implemented');
// ok: unfinished-implementation
throw new Error('Invalid tournament');

// ruleid: skipped-test
test.skip('unfinished', () => {});
// ruleid: skipped-test
it.skip.each([1])('unfinished', () => {});
// ok: skipped-test
test('complete', () => { verify(); });
// ok: skipped-test
queue.skip('item');

// ruleid: focused-test
test.only('focused', () => {});
// ruleid: focused-test
describe.only('focused suite', () => {});
// ok: focused-test
test('complete', () => { verify(); });
