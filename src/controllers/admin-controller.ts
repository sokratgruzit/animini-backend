import { Response } from 'express';
import { z } from 'zod';
import { AuthRequest } from '../types/auth';
import { adminService } from '../services/admin-service';
import { adminActionSchema } from '../utils/validation';

export const approveVideo = async (req: AuthRequest, res: Response) => {
  try {
    const video = await adminService.approveVideo(req.params.id);
    return res.json({ success: true, data: video });
  } catch (e: any) {
    return res.status(500).json({ success: false, message: e.message });
  }
};

export const recallToModeration = async (req: AuthRequest, res: Response) => {
  try {
    const { reason } = adminActionSchema.parse(req.body);
    const video = await adminService.recallToModeration(req.params.id, reason);
    return res.json({ success: true, data: video });
  } catch (e: any) {
    return res.status(500).json({ success: false, message: e.message });
  }
};

export const terminateVideo = async (req: AuthRequest, res: Response) => {
  try {
    const { reason } = adminActionSchema.parse(req.body);
    const result = await adminService.terminateVideo(req.params.id, reason);

    // FIXED: Result already contains { success: true }, so we just return it
    return res.json(result);
  } catch (e: any) {
    if (e instanceof z.ZodError) {
      return res.status(400).json({ success: false, errors: e.issues });
    }
    return res.status(500).json({ success: false, message: e.message });
  }
};

export const getModerationQueue = async (req: AuthRequest, res: Response) => {
  try {
    const queue = await adminService.getModerationQueue();
    return res.json({ success: true, data: queue });
  } catch (e: any) {
    return res.status(500).json({ success: false, message: e.message });
  }
};
