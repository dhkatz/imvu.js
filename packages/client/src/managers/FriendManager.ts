import { BaseManager } from './BaseManager.js';
import { User } from '../resources/index.js';
import type { Collection } from '../collections/Collection.js';

/**
 * Manage a client's friends list.
 */
export class FriendManager extends BaseManager {
	/**
	 * An asynchronous generator which yields each `User` on the client's friends list.
	 */
	public list(): Collection<User> {
		return this.client.collection(`/user/user-${this.client.account.id}/friends`, User);
	}

	public async count(): Promise<number> {
		return this.list().count();
	}

	public async add(user: User): Promise<boolean>;
	public async add(username: string): Promise<boolean>;
	public async add(id: number): Promise<boolean>;
	public async add(user: User | string | number): Promise<boolean> {
		const id = await this.client.utils.id(user, true);

		try {
			await this.client.request(`/user/user-${this.client.account.id}/outbound_friend_requests`, {
				method: 'POST',
				data: { id: `https://api.imvu.com/user/user-${id}` },
			});
		} catch {
			return false;
		}

		return true;
	}

	/** People who sent this account a friend request it hasn't answered yet. */
	public requests(): Collection<User> {
		return this.client.collection(`/user/user-${this.client.account.id}/inbound_friend_requests`, User);
	}

	/** People this account sent a friend request that they haven't answered yet. */
	public sent(): Collection<User> {
		return this.client.collection(`/user/user-${this.client.account.id}/outbound_friend_requests`, User);
	}

	/** Accept someone's friend request (see {@link requests}). `false` if there's none from them, or IMVU refuses. */
	public async accept(user: User | string | number): Promise<boolean> {
		return this.answer(user, 'accept');
	}

	/** Decline someone's friend request. `false` if there's none from them, or IMVU refuses. */
	public async decline(user: User | string | number): Promise<boolean> {
		return this.answer(user, 'reject');
	}

	/**
	 * Accept every incoming friend request, checking on an interval.
	 * Returns a function that stops the watcher.
	 *
	 * ```ts
	 * const stop = client.account.friends.autoAccept();
	 * // later: stop();
	 * ```
	 *
	 * One check runs at a time; a request that fails to accept is retried on
	 * the next check, and one failure never stops the others. `onAccept`
	 * runs after each accepted request, with the new friend.
	 */
	public autoAccept(options: { intervalMs?: number; onAccept?: (user: User) => void } = {}): () => void {
		const intervalMs = options.intervalMs ?? 30_000;
		let stopped = false;
		let checking = false;

		const check = async (): Promise<void> => {
			if (stopped || checking) return;
			checking = true;
			try {
				for await (const user of this.requests()) {
					if (stopped) break;
					if (await this.accept(user)) options.onAccept?.(user);
				}
			} catch {
				// A failed check is retried on the next interval.
			} finally {
				checking = false;
			}
		};

		void check();
		const timer = setInterval(() => void check(), intervalMs);
		timer.unref?.();

		return () => {
			stopped = true;
			clearInterval(timer);
		};
	}

	private async answer(user: User | string | number, status: 'accept' | 'reject'): Promise<boolean> {
		const id = await this.client.utils.id(user, true);

		try {
			await this.client.request(`/user/user-${this.client.account.id}/inbound_friend_requests/user-${id}`, {
				method: 'POST',
				data: { status },
			});
		} catch {
			return false;
		}

		return true;
	}

	public async remove(user: User): Promise<boolean>;
	public async remove(username: string): Promise<boolean>;
	public async remove(id: number): Promise<boolean>;
	public async remove(user: User | string | number): Promise<boolean> {
		const id = await this.client.utils.id(user, true);

		try {
			await this.client.request(`/user/user-${this.client.account.id}/friends/user-${id}`, { method: 'DELETE' });
		} catch {
			return false;
		}

		return true;
	}
}
