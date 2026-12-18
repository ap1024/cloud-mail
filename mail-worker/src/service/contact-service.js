import orm from '../entity/orm';
import email from '../entity/email';
import { and, desc, eq, ne } from 'drizzle-orm';
import { emailConst, isDel } from '../const/entity-const';
import verifyUtils from '../utils/verify-utils';

// 最近联系人：汇总该用户收件与发件记录中的地址，用于发件时的地址联想与联系人列表。
const contactService = {

	async recent(c, userId, size = 200) {
		const limit = Math.min(Math.max(Number(size) || 200, 1), 500);

		const rows = await orm(c).select({
			sendEmail: email.sendEmail,
			name: email.name,
			recipient: email.recipient,
			cc: email.cc,
			bcc: email.bcc,
			type: email.type,
			createTime: email.createTime
		}).from(email)
			.where(and(
				eq(email.userId, userId),
				eq(email.isDel, isDel.NORMAL),
				ne(email.status, emailConst.status.SAVING)
			))
			.orderBy(desc(email.emailId))
			.limit(1000)
			.all();

		const map = new Map();

		const push = (address, name, lastTime) => {
			address = String(address ?? '').trim();
			if (!verifyUtils.isEmail(address)) {
				return;
			}

			const key = address.toLowerCase();
			const exists = map.get(key);

			if (exists) {
				if (!exists.name && name) {
					exists.name = name;
				}
				return;
			}

			map.set(key, {
				email: address,
				name: name || '',
				lastTime: lastTime || ''
			});
		};

		const pushJsonList = (value, lastTime) => {
			if (!value) {
				return;
			}
			try {
				const list = JSON.parse(value);
				if (Array.isArray(list)) {
					list.forEach(item => {
						if (item && typeof item === 'object') {
							push(item.address, item.name, lastTime);
						} else {
							push(item, '', lastTime);
						}
					});
				}
			} catch (e) {
				// 历史数据可能不是 JSON，按逗号分隔的地址处理
				String(value).split(',').forEach(item => push(item, '', lastTime));
			}
		};

		for (const row of rows) {
			if (row.type === emailConst.type.RECEIVE) {
				push(row.sendEmail, row.name, row.createTime);
			} else {
				pushJsonList(row.recipient, row.createTime);
				pushJsonList(row.cc, row.createTime);
				pushJsonList(row.bcc, row.createTime);
			}

			if (map.size >= limit) {
				break;
			}
		}

		return Array.from(map.values()).slice(0, limit);
	}
};

export default contactService;