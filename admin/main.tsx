import { createRoot } from 'react-dom/client';
import { useState } from 'react';
import {
  Admin, BooleanField, BooleanInput, Create, DataTable, DateField, DeleteWithConfirmButton, Edit,
  Form, List, Login, NumberField, NumberInput, PasswordInput, ReferenceField, Resource, SaveButton, SearchInput,
  SelectField, SelectInput, SimpleForm, TextInput, Toolbar, fetchUtils, maxLength, maxValue,
  minValue, required, useLogin, useNotify, type AuthProvider,
} from 'react-admin';
import simpleRestProvider from 'ra-data-simple-rest';
import polyglot from 'ra-i18n-polyglot';
import english from 'ra-language-english';

const base = '/api/admin';
const data = simpleRestProvider(base);
const session = (options?: RequestInit) => fetchUtils.fetchJson(base + '/session', options);
const auth: AuthProvider = {
  login: async ({ username, password, newPassword }) => {
    await session({ method: 'POST', body: JSON.stringify({ username, password, newPassword }) });
  },
  logout: async () => { await session({ method: 'DELETE' }).catch(() => undefined); },
  checkAuth: async () => { await session(); },
  checkError: async ({ status }) => { if (status === 401) throw Error('请重新登录'); },
  getIdentity: async () => (await session()).json,
};

function OperatorLogin() {
  const login = useLogin();
  const notify = useNotify();
  const [changingPassword, setChangingPassword] = useState(false);
  return (
    <Login>
      <Form onSubmit={async (values: Record<string, unknown>) => {
        const { username, password, newPassword, repeatPassword } = values;
        if (changingPassword && newPassword !== repeatPassword) {
          notify('两次输入的新密码不一致', { type: 'warning' });
          return;
        }
        try {
          await login({ username, password, newPassword: changingPassword ? newPassword : undefined });
        } catch (error) {
          const response = error as { body?: { code?: string }; message?: string };
          if (response.body?.code === 'password_change_required') setChangingPassword(true);
          else notify(response.message ?? '登录失败', { type: 'error' });
        }
      }}>
        <div style={{ padding: '0 1rem 1rem', display: 'grid', gap: '.65rem' }}>
          {changingPassword && <h2 style={{ fontSize: '1.1rem', margin: 0 }}>首次登录请更换密码</h2>}
          <TextInput source="username" label="账号" autoComplete="username" validate={required()} fullWidth />
          <PasswordInput source="password" label={changingPassword ? '初始密码' : '密码'}
            autoComplete="current-password" validate={required()} fullWidth />
          {changingPassword && <>
            <PasswordInput source="newPassword" label="新密码" autoComplete="new-password"
              helperText="至少 16 个字符" validate={required()} fullWidth />
            <PasswordInput source="repeatPassword" label="确认新密码" autoComplete="new-password"
              validate={required()} fullWidth />
          </>}
          <SaveButton label={changingPassword ? '更换密码并登录' : '登录'} icon={null} />
        </div>
      </Form>
    </Login>
  );
}

const i18n = polyglot(() => ({
  ...english,
  ra: {
    ...english.ra,
    auth: { ...english.ra.auth, username: '账号', password: '密码', user_menu: '运营账号', sign_in: '登录',
      sign_in_error: '登录失败，请检查账号和密码', logout: '退出登录' },
    action: { ...english.ra.action, create: '新建', edit: '编辑', save: '保存', delete: '删除',
      cancel: '取消', back: '返回', list: '列表', search: '搜索', export: '导出', refresh: '刷新',
      add_filter: '添加筛选', remove_filter: '移除此项筛选' },
    navigation: { ...english.ra.navigation, no_results: '暂无记录', no_filtered_results: '没有符合条件的记录',
      clear_filters: '清除筛选', page_rows_per_page: '每页行数', page_range_info: '%{offsetBegin}–%{offsetEnd} / %{total}' },
    page: { ...english.ra.page, create: '新建%{name}', edit: '编辑%{name} · %{recordRepresentation}', empty: '暂无记录',
      invite: '创建第一条记录' },
    notification: { ...english.ra.notification, created: '已创建', updated: '已保存', deleted: '已删除' },
    validation: { ...english.ra.validation, required: '必填' },
  },
}), 'zh-CN');

const search = <SearchInput key="search" source="q" alwaysOn />;
const noDelete = <Toolbar><SaveButton /></Toolbar>;
const modes = [
  { id: 'endless', name: '无尽' }, { id: 'daily', name: '今日同图' },
  { id: 'blitz', name: '极速' }, { id: 'stage', name: '试炼' },
];
const kinds = [{ id: 'theme', name: '主题' }, { id: 'skin', name: '外观' }];
const intensities = [{ id: 'standard', name: '标准' }, { id: 'genius', name: '天才' }];
const newest = { field: 'created', order: 'DESC' } as const;
const messageFields = [
  <TextInput key="title" source="title" label="标题" validate={[required(), maxLength(64)]} />,
  <TextInput key="message" source="message" label="正文" multiline minRows={3} validate={[required(), maxLength(400)]} />,
  <BooleanInput key="enabled" source="enabled" label="发布到游戏菜单" defaultValue={false} />,
];

createRoot(document.getElementById('root')!).render(
  <Admin title="破层运营后台" authProvider={auth} dataProvider={data} i18nProvider={i18n} loginPage={OperatorLogin} requireAuth>
    <Resource name="overview" options={{ label: '运营概览' }} list={() =>
      <List pagination={false} actions={false}>
        <DataTable bulkActionButtons={false} rowClick={false}>
          <DataTable.Col source="label" label="指标" disableSort />
          <DataTable.NumberCol source="value" label="数值" disableSort />
        </DataTable>
      </List>} />
    <Resource name="players" options={{ label: '玩家' }} recordRepresentation="nickname" list={() =>
      <List filters={[search]} sort={{ field: 'last_seen', order: 'DESC' }}>
        <DataTable bulkActionButtons={false} rowClick="edit">
          <DataTable.Col source="nickname" label="昵称" />
          <DataTable.Col source="nickname_override" label="运营显示名" />
          <DataTable.Col source="id" label="玩家 ID" />
          <DataTable.NumberCol source="crystals" label="联机碎晶" />
          <DataTable.Col source="banned" label="已封禁" field={BooleanField} />
          <DataTable.Col source="last_seen" label="最近活跃"><DateField source="last_seen" showTime /></DataTable.Col>
        </DataTable>
      </List>} edit={() =>
      <Edit mutationMode="pessimistic"><SimpleForm toolbar={noDelete}>
        <TextInput source="id" label="玩家 ID" readOnly />
        <TextInput source="nickname" label="游戏昵称" readOnly />
        <TextInput source="nickname_override" label="排行榜显示名" validate={maxLength(12)} />
        <NumberInput source="crystals" label="联机碎晶" readOnly />
        <BooleanInput source="banned" label="封禁联机访问" />
      </SimpleForm></Edit>} />
    <Resource name="scores" options={{ label: '成绩审核' }} list={() =>
      <List sort={newest} filters={[search, <SelectInput key="mode" source="mode" label="模式" choices={modes} />,
        <BooleanInput key="hidden" source="hidden" label="已隐藏" />]}>
        <DataTable bulkActionButtons={false} rowClick="edit">
          <DataTable.Col source="player_id" label="玩家"><ReferenceField source="player_id" reference="players" /></DataTable.Col>
          <DataTable.Col source="mode" label="模式"><SelectField source="mode" choices={modes} emptyText="特殊玩法" /></DataTable.Col>
          <DataTable.NumberCol source="score" label="分数" />
          <DataTable.NumberCol source="depth" label="层数 / 关数" />
          <DataTable.NumberCol source="difficulty" label="难度值" />
          <DataTable.Col source="intensity" label="强度"><SelectField source="intensity" choices={intensities} /></DataTable.Col>
          <DataTable.Col source="hidden" label="已隐藏" field={BooleanField} />
          <DataTable.Col source="created" label="时间"><DateField source="created" showTime /></DataTable.Col>
        </DataTable>
      </List>} edit={() =>
      <Edit mutationMode="pessimistic"><SimpleForm toolbar={noDelete}>
        <TextInput source="player_id" label="玩家 ID" readOnly />
        <TextInput source="mode" label="模式" readOnly />
        <NumberInput source="score" label="分数" readOnly />
        <BooleanInput source="hidden" label="从排行榜与通关率统计隐藏" />
      </SimpleForm></Edit>} />
    <Resource name="announcements" options={{ label: '公告' }} recordRepresentation="title" list={() =>
      <List filters={[search]} sort={{ field: 'updated', order: 'DESC' }}>
        <DataTable bulkActionButtons={false} rowClick="edit">
          <DataTable.Col source="title" label="标题" />
          <DataTable.Col source="enabled" label="已发布" field={BooleanField} />
          <DataTable.Col source="updated" label="最后更新"><DateField source="updated" showTime /></DataTable.Col>
        </DataTable>
      </List>} create={() =>
      <Create redirect="list"><SimpleForm>{messageFields}</SimpleForm></Create>} edit={() =>
      <Edit mutationMode="pessimistic"><SimpleForm toolbar={<Toolbar><SaveButton /><DeleteWithConfirmButton /></Toolbar>}>
        {messageFields}
      </SimpleForm></Edit>} />
    <Resource name="catalog" options={{ label: '卡池配置' }} recordRepresentation="label" list={() =>
      <List filters={[search, <SelectInput key="kind" source="kind" label="分类" choices={kinds} />]}>
        <DataTable bulkActionButtons={false} rowClick="edit">
          <DataTable.Col source="label" label="奖励" />
          <DataTable.Col source="kind" label="分类"><SelectField source="kind" choices={kinds} /></DataTable.Col>
          <DataTable.Col source="enabled" label="开放" field={BooleanField} />
        </DataTable>
      </List>} edit={() =>
      <Edit mutationMode="pessimistic"><SimpleForm toolbar={noDelete}>
        <TextInput source="label" label="奖励" readOnly />
        <BooleanInput source="enabled" label="加入联机卡池" />
      </SimpleForm></Edit>} />
    <Resource name="inventory" options={{ label: '道具库存' }} list={() =>
      <List filters={[search]} sort={newest}>
        <DataTable bulkActionButtons={false} rowClick={false}>
          <DataTable.Col source="player_id" label="玩家"><ReferenceField source="player_id" reference="players" /></DataTable.Col>
          <DataTable.Col source="card_id" label="奖励"><ReferenceField source="card_id" reference="catalog" /></DataTable.Col>
          <DataTable.Col source="created" label="获得时间"><DateField source="created" showTime /></DataTable.Col>
        </DataTable>
      </List>} />
    <Resource name="packs" options={{ label: '开包流水' }} list={() =>
      <List filters={[search]} sort={newest}>
        <DataTable bulkActionButtons={false} rowClick={false}>
          <DataTable.Col source="player_id" label="玩家"><ReferenceField source="player_id" reference="players" /></DataTable.Col>
          <DataTable.Col source="request_id" label="请求编号" />
          <DataTable.NumberCol source="count" label="卡片数" />
          <DataTable.NumberCol source="cost" label="消耗" />
          <DataTable.NumberCol source="balance" label="剩余碎晶" />
          <DataTable.Col source="created" label="时间"><DateField source="created" showTime /></DataTable.Col>
        </DataTable>
      </List>} />
    <Resource name="grants" options={{ label: '碎晶发放' }} list={() =>
      <List filters={[search]} sort={newest}>
        <DataTable bulkActionButtons={false} rowClick={false}>
          <DataTable.Col source="player_id" label="玩家"><ReferenceField source="player_id" reference="players" /></DataTable.Col>
          <DataTable.NumberCol source="crystals" label="发放碎晶" />
          <DataTable.Col source="reason" label="原因" />
          <DataTable.Col source="created" label="时间"><DateField source="created" showTime /></DataTable.Col>
        </DataTable>
      </List>} create={() =>
      <Create redirect="list"><SimpleForm>
        <TextInput source="player_id" label="玩家 ID" validate={[required(), maxLength(96)]} />
        <NumberInput source="crystals" label="数量" step={1} validate={[required(), minValue(1), maxValue(100000)]} />
        <TextInput source="reason" label="发放原因" validate={[required(), maxLength(200)]} />
      </SimpleForm></Create>} />
    <Resource name="settings" options={{ label: '服务设置' }} recordRepresentation="label" list={() =>
      <List pagination={false}>
        <DataTable bulkActionButtons={false} rowClick="edit">
          <DataTable.Col source="label" label="功能" />
          <DataTable.Col source="enabled" label="开放" field={BooleanField} />
        </DataTable>
      </List>} edit={() =>
      <Edit mutationMode="pessimistic"><SimpleForm toolbar={noDelete}>
        <TextInput source="label" label="功能" readOnly />
        <BooleanInput source="enabled" label="开放" />
      </SimpleForm></Edit>} />
    <Resource name="audit" options={{ label: '运营日志' }} list={() =>
      <List filters={[search]} sort={newest}>
        <DataTable bulkActionButtons={false} rowClick={false}>
          <DataTable.Col source="action" label="操作" />
          <DataTable.Col source="target" label="对象" />
          <DataTable.Col source="created" label="时间"><DateField source="created" showTime /></DataTable.Col>
        </DataTable>
      </List>} />
  </Admin>
);
