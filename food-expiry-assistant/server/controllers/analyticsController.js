import {
  generateReportCsv,
  generateReportData,
  getDashboardAnalytics,
} from '../services/analyticsService.js';

export async function handleGetDashboardAnalytics(req, res, next) {
  try {
    const analytics = await getDashboardAnalytics(req.db, req.user, {
      storeId: req.query.storeId,
    });
    res.status(200).json({
      success: true,
      data: {
        kpis: analytics.kpis,
        charts: analytics.charts,
      },
    });
  } catch (err) {
    next(err);
  }
}

export async function handleGetReport(req, res, next) {
  try {
    const report = await generateReportData(req.db, req.user, {
      type: req.query.type || 'near_expiry',
      storeId: req.query.storeId,
    });
    res.status(200).json({ success: true, data: report });
  } catch (err) {
    next(err);
  }
}

export async function handleExportReportCsv(req, res, next) {
  try {
    const { filename, csv } = await generateReportCsv(req.db, req.user, {
      type: req.query.type || 'near_expiry',
      storeId: req.query.storeId,
    });
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.status(200).send(csv);
  } catch (err) {
    next(err);
  }
}
