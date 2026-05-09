# Render / Railway 复制填写

## Render

项目类型：

```text
Web Service
```

运行环境：

```text
Node
```

Build Command：

```text
npm install
```

Start Command：

```text
npm start
```

环境变量：

```text
FEISHU_APP_ID=你的飞书自建应用 App ID
FEISHU_APP_SECRET=你的飞书自建应用 App Secret
FEISHU_BASE_TOKEN=LTNAbCQJ7a1zVVs3hcAcvjM6n2w
FEISHU_REGION_TABLE_ID=tblEWw8cXvTgQc3w
```

部署成功后，把 Render 生成的 HTTPS 地址复制到飞书开放平台：

```text
网页应用配置 > 桌面端主页
网页应用配置 > 移动端主页
```

## Railway

Start Command：

```text
npm start
```

Variables：

```text
FEISHU_APP_ID=你的飞书自建应用 App ID
FEISHU_APP_SECRET=你的飞书自建应用 App Secret
FEISHU_BASE_TOKEN=LTNAbCQJ7a1zVVs3hcAcvjM6n2w
FEISHU_REGION_TABLE_ID=tblEWw8cXvTgQc3w
```

生成公开域名后，把 HTTPS 地址复制到飞书开放平台的网页应用主页。

## 飞书权限提醒

飞书自建应用需要开通多维表格读取权限，并且需要能访问这张多维表格。如果网页能打开但地图没有数据，优先检查：

```text
1. FEISHU_APP_ID / FEISHU_APP_SECRET 是否填对
2. 自建应用是否开通多维表格读取记录和读取字段权限
3. 自建应用是否被添加到对应多维表格的协作者或授权范围
```
