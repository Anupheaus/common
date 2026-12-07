// tslint:disable:no-console
import '../extensions/promise';
import type { PromiseMaybe } from '../extensions';
import { Event } from './Event';

function createEvent() {
  return Event.create<(something: string) => PromiseMaybe>();
}

describe('events', () => {

  describe('Event', () => {

    it('can be invoked', () => {
      const a = createEvent();
      let result: string | undefined;
      a(something => { result = something; });
      expect(result).to.be.undefined;
      Event.raise(a, 'hey');
      expect(result).to.eq('hey');
      Event.dispose(a);
    });

    it('only calls the subscribers once each invocation', () => {
      const a = createEvent();
      let count = 0;
      a(() => { count++; });
      expect(count).to.eq(0);
      Event.raise(a, 'hey');
      expect(count).to.eq(1);
      Event.raise(a, 'again');
      expect(count).to.eq(2);
      Event.dispose(a);
    });

    it('works asynchronously', async () => {
      const a = createEvent();
      let count = 0;
      a(async () => {
        await Promise.delay(1);
        count++;
      });
      expect(count).to.eq(0);
      const promise = Event.raise(a, 'hey');
      expect(count).to.eq(0);
      await promise;
      expect(count).to.eq(1);
      await Event.raise(a, 'again');
      expect(count).to.eq(2);
      Event.dispose(a);
    });

    it('handles subscriptions being disposed during handling an event', async () => {
      const a = createEvent();
      let unsub2Called = false;
      let canUnsubscribe2Now = false;
      a(() => {
        // eslint-disable-next-line @typescript-eslint/no-use-before-define
        if (canUnsubscribe2Now) { unsub2(); }
      });
      const unsub2 = a(() => { unsub2Called = true; });
      expect(unsub2Called).to.be.false;
      Event.raise(a, 'test');
      expect(unsub2Called).to.be.true;
      unsub2Called = false;
      canUnsubscribe2Now = true;
      expect(unsub2Called).to.be.false;
      Event.raise(a, 'test');
      expect(unsub2Called).to.be.false;
      Event.dispose(a);
    });

    it('will not error and will do nothing if a subscription\'s unsubscribe is called more than once', () => {
      const a = createEvent()
      const unsub = a(() => void 0);
      unsub();
      expect(() => unsub()).not.to.throw();
    });

    it('does not error if the unsubscribe is called after being disposed', () => {
      const a = createEvent()
      const unsub = a(() => void 0);
      Event.dispose(a);
      expect(() => unsub()).not.to.throw();
    });

    it('errors if it has been disposed and we try and subscribe to it', () => {
      const a = createEvent();
      Event.dispose(a);
      expect(() => a(() => void 0)).to.throw();
    });

    it('errors if it has been disposed and we try and invoke it', () => {
      const a = createEvent();
      Event.dispose(a);
      expect(() => Event.raise(a, 'fdfd')).to.throw();
    });

    it('errors if it has been disposed and we try and dispose of it again', () => {
      const a = createEvent();
      Event.dispose(a);
      expect(() => Event.dispose(a)).to.throw();
    });

    it('can be enabled and disabled', () => {
      const a = createEvent();
      let subscriberCalled = false;
      a(() => { subscriberCalled = true; });
      Event.disable(a);
      Event.raise(a, 'fdfd');
      expect(subscriberCalled).to.be.false;
      Event.enable(a);
      Event.raise(a, 'fdfd');
      expect(subscriberCalled).to.be.true;
      Event.dispose(a);
    });

    it('can dispose of multiple events at the same time', () => {
      const a = createEvent();
      const b = createEvent();
      expect(() => Event.raise(a, 'hey')).not.to.throw();
      expect(() => Event.raise(b, 'hey')).not.to.throw();
      Event.dispose(a, b);
      expect(() => Event.raise(a, 'hey')).to.throw();
      expect(() => Event.raise(b, 'hey')).to.throw();
    });

    describe('orderIndex', () => {
      it('calls handlers in orderIndex order regardless of subscription order', () => {
        const a = Event.create<() => void>();
        const order: number[] = [];
        a(() => { order.push(3); }, { orderIndex: 3 });
        a(() => { order.push(1); }, { orderIndex: 1 });
        a(() => { order.push(2); }, { orderIndex: 2 });
        Event.raise(a);
        expect(order).to.eql([1, 2, 3]);
        Event.dispose(a);
      });
    });

    describe('raisePreviousEventsOnNewSubscribers', () => {
      it('replays the last event to a new subscriber', () => {
        const a = Event.create<(value: string) => void>({ raisePreviousEventsOnNewSubscribers: true });
        let received: string | undefined;
        Event.raise(a, 'initial');
        a(value => { received = value; });
        expect(received).to.equal('initial');
        Event.dispose(a);
      });

      it('does not replay when option is not set', () => {
        const a = Event.create<(value: string) => void>();
        let received: string | undefined;
        Event.raise(a, 'initial');
        a(value => { received = value; });
        expect(received).to.be.undefined;
        Event.dispose(a);
      });
    });

    describe('unsubscribe', () => {
      it('calling the returned function stops the handler receiving events', () => {
        const a = Event.create<(v: string) => void>();
        let count = 0;
        const unsub = a(() => count++);
        Event.raise(a, 'first');
        unsub();
        Event.raise(a, 'second');
        expect(count).to.equal(1);
        Event.dispose(a);
      });
    });

    describe('error handling', () => {
      it('a throwing handler propagates the error synchronously from Event.raise', () => {
        const a = Event.create<() => void>();
        a(() => { throw new Error('handler error'); });
        expect(() => Event.raise(a)).to.throw('handler error');
        Event.dispose(a);
      });
    });

  });

  describe('Event execution modes', () => {

    it('returns each concurrent handler result in an array', () => {
      const event = Event.create<() => number>();
      event(() => 1);
      event(() => 2);
      expect(Event.raise(event)).to.eql([1, 2]);
    });

    it('does not start the next in-turn handler until the previous one has finished', async () => {
      const event = Event.create<() => PromiseMaybe<string>>({ mode: 'in-turn' });
      const first = Promise.createDeferred<string>();
      let isSecondStarted = false;
      event(() => first);
      event(() => { isSecondStarted = true; return 'second'; });
      const result = Event.raise(event);
      expect(isSecondStarted).to.be.false;
      first.resolve('first');
      expect(await result).to.eql(['first', 'second']);
    });

    it('returns in-turn results synchronously when no handler is asynchronous', () => {
      const event = Event.create<() => number>({ mode: 'in-turn' });
      event(() => 1);
      event(() => 2);
      expect(Event.raise(event)).to.eql([1, 2]);
    });

    it('carries on past a rejected in-turn handler, putting the error in its place', async () => {
      const event = Event.create<() => PromiseMaybe<string>>({ mode: 'in-turn' });
      const failure = new globalThis.Error('failed');
      event(() => Promise.reject(failure));
      event(() => 'next');
      expect(await Event.raise(event)).to.eql([failure, 'next']);
    });

    it('skips an in-turn handler unsubscribed by an earlier one', () => {
      const event = Event.create<() => number>({ mode: 'in-turn' });
      let unsubscribe: () => void = () => void 0;
      event(() => { unsubscribe(); return 1; });
      unsubscribe = event(() => 2);
      expect(Event.raise(event)).to.eql([1]);
    });

    it('passes each passthrough result to the next handler', () => {
      const event = Event.create<(value: number, previous?: number) => number>({ mode: 'passthrough' });
      event(value => value + 1);
      event((value, previous = 0) => previous * value);
      expect(Event.raise(event, 3)).to.equal(12);
    });

    it('waits for asynchronous passthrough handlers', async () => {
      const event = Event.create<(previous?: string) => PromiseMaybe<string>>({ mode: 'passthrough' });
      event(async () => 'a');
      event(previous => `${previous}b`);
      expect(await Event.raise(event)).to.equal('ab');
    });

    it('hands a rejection to the next passthrough handler', async () => {
      const event = Event.create<(previous?: unknown) => PromiseMaybe<unknown>>({ mode: 'passthrough' });
      const failure = new globalThis.Error('failed');
      event(() => Promise.reject(failure));
      event(previous => previous);
      expect(await Event.raise(event)).to.equal(failure);
    });

    it('skips a passthrough handler unsubscribed by an earlier one', () => {
      const event = Event.create<(previous?: number) => number>({ mode: 'passthrough' });
      let unsubscribe: () => void = () => void 0;
      event(() => { unsubscribe(); return 1; });
      unsubscribe = event(() => 2);
      expect(Event.raise(event)).to.equal(1);
    });

  });

  describe('Event state', () => {

    it('reports and changes whether it is enabled', () => {
      const event = Event.create<() => void>();
      expect(Event.isEnabled(event)).to.be.true;
      Event.setEnabled(event, false);
      expect(Event.isEnabled(event)).to.be.false;
      Event.setEnabled(event, true);
      expect(Event.isEnabled(event)).to.be.true;
    });

    it('counts its current subscriptions', () => {
      const event = Event.create<() => void>();
      const unsubscribe = event(() => void 0);
      event(() => void 0);
      expect(Event.getSubscriptionCountFor(event)).to.equal(2);
      unsubscribe();
      expect(Event.getSubscriptionCountFor(event)).to.equal(1);
    });

    const operations = {
      enable: Event.enable,
      disable: Event.disable,
      setEnabled: (event: ReturnType<typeof createEvent>) => Event.setEnabled(event, true),
      isEnabled: Event.isEnabled,
      getSubscriptionCountFor: Event.getSubscriptionCountFor,
    };

    Object.entries(operations).forEach(([name, operation]) => {
      it(`${name} throws once the event is disposed`, () => {
        const event = createEvent();
        Event.dispose(event);
        expect(() => operation(event)).to.throw('disposed');
      });
    });

  });

});
