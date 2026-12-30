import {
  TicketCategory,
  TicketPriority,
  TicketStatus,
  UserRole,
} from "@prisma/client";
import { prisma } from "../prisma";
import { AppError } from "../middleware/error";

function generateTicketCode(): string {
  const datePart = new Date().toISOString().slice(0, 10).replace(/-/g, "");
  const rand = Math.floor(1000 + Math.random() * 9000);
  return `TCK-${datePart}-${rand}`;
}

export const ticketService = {
  async createTicket(input: {
    customerId: string;
    category: TicketCategory;
    priority?: TicketPriority;
    subject: string;
    message: string;
    orderCode?: string;
    serialNumber?: string;
  }) {
    let orderId: string | undefined;
    let warrantyRecordId: string | undefined;
    let normalizedSn: string | undefined;

    if (input.orderCode?.trim()) {
      const order = await prisma.order.findUnique({
        where: { orderCode: input.orderCode.trim().toUpperCase() },
      });
      if (!order) {
        throw new AppError(
          404,
          `Không tìm thấy mã đơn hàng "${input.orderCode}".`,
          "ORDER_NOT_FOUND"
        );
      }
      orderId = order.id;
    }

    if (input.serialNumber?.trim()) {
      normalizedSn = input.serialNumber.trim().toUpperCase();
      const warranty = await prisma.warrantyRecord.findFirst({
        where: {
          serialNumberSnapshot: { equals: normalizedSn, mode: "insensitive" },
        },
      });
      if (warranty) {
        warrantyRecordId = warranty.id;
        if (!orderId) orderId = warranty.orderId;
      }
    }

    const ticket = await prisma.supportTicket.create({
      data: {
        ticketCode: generateTicketCode(),
        customerId: input.customerId,
        category: input.category,
        priority: input.priority || TicketPriority.MEDIUM,
        subject: input.subject.trim(),
        orderId,
        serialNumber: normalizedSn,
        warrantyRecordId,
        status: TicketStatus.NEW,
        messages: {
          create: {
            senderId: input.customerId,
            message: input.message.trim(),
            isStaffReply: false,
          },
        },
      },
      include: {
        customer: { select: { id: true, fullName: true, email: true } },
        order: { select: { id: true, orderCode: true } },
        warrantyRecord: true,
        messages: {
          include: {
            sender: { select: { id: true, fullName: true, role: true } },
          },
          orderBy: { createdAt: "asc" },
        },
      },
    });

    return ticket;
  },

  async listTickets(filters: {
    customerId?: string;
    status?: TicketStatus;
    category?: TicketCategory;
  }) {
    return prisma.supportTicket.findMany({
      where: {
        ...(filters.customerId ? { customerId: filters.customerId } : {}),
        ...(filters.status ? { status: filters.status } : {}),
        ...(filters.category ? { category: filters.category } : {}),
      },
      orderBy: { updatedAt: "desc" },
      include: {
        customer: {
          select: { id: true, fullName: true, email: true, phone: true },
        },
        assignedStaff: {
          select: { id: true, fullName: true, role: true },
        },
        order: { select: { id: true, orderCode: true, status: true } },
        warrantyRecord: true,
        messages: {
          include: {
            sender: { select: { id: true, fullName: true, role: true } },
          },
          orderBy: { createdAt: "asc" },
        },
      },
    });
  },

  async getTicketById(ticketId: string, requester: { id: string; role: UserRole }) {
    const ticket = await prisma.supportTicket.findFirst({
      where: {
        OR: [{ id: ticketId }, { ticketCode: ticketId }],
      },
      include: {
        customer: {
          select: { id: true, fullName: true, email: true, phone: true },
        },
        assignedStaff: { select: { id: true, fullName: true, role: true } },
        order: { select: { id: true, orderCode: true, status: true } },
        warrantyRecord: true,
        messages: {
          include: {
            sender: { select: { id: true, fullName: true, role: true } },
          },
          orderBy: { createdAt: "asc" },
        },
      },
    });

    if (!ticket) {
      throw new AppError(404, "Không tìm thấy phiếu hỗ trợ.", "TICKET_NOT_FOUND");
    }

    if (
      requester.role === UserRole.CUSTOMER &&
      ticket.customerId !== requester.id
    ) {
      throw new AppError(
        403,
        "Bạn không có quyền xem phiếu hỗ trợ của người khác.",
        "FORBIDDEN"
      );
    }

    return ticket;
  },

  async addMessage(input: {
    ticketId: string;
    senderId: string;
    senderRole: UserRole;
    message: string;
  }) {
    const ticket = await this.getTicketById(input.ticketId, {
      id: input.senderId,
      role: input.senderRole,
    });

    if (ticket.status === TicketStatus.CLOSED) {
      throw new AppError(
        400,
        "Phiếu hỗ trợ đã đóng, không thể gửi thêm phản hồi.",
        "TICKET_CLOSED"
      );
    }

    const isStaff = input.senderRole !== UserRole.CUSTOMER;

    await prisma.$transaction(async (tx) => {
      await tx.ticketMessage.create({
        data: {
          ticketId: ticket.id,
          senderId: input.senderId,
          message: input.message.trim(),
          isStaffReply: isStaff,
        },
      });

      await tx.supportTicket.update({
        where: { id: ticket.id },
        data: {
          ...(isStaff && ticket.status === TicketStatus.NEW
            ? { status: TicketStatus.IN_PROGRESS }
            : {}),
          ...(isStaff && !ticket.assignedStaffId
            ? { assignedStaffId: input.senderId }
            : {}),
        },
      });
    });

    return this.getTicketById(ticket.id, {
      id: input.senderId,
      role: input.senderRole,
    });
  },

  async updateStatus(input: {
    ticketId: string;
    staffId: string;
    status: TicketStatus;
  }) {
    const ticket = await prisma.supportTicket.findFirst({
      where: {
        OR: [{ id: input.ticketId }, { ticketCode: input.ticketId }],
      },
    });
    if (!ticket) {
      throw new AppError(404, "Không tìm thấy phiếu hỗ trợ.", "TICKET_NOT_FOUND");
    }

    return prisma.supportTicket.update({
      where: { id: ticket.id },
      data: {
        status: input.status,
        assignedStaffId: ticket.assignedStaffId || input.staffId,
        closedAt: input.status === TicketStatus.CLOSED ? new Date() : null,
      },
      include: {
        customer: { select: { id: true, fullName: true, email: true } },
        assignedStaff: { select: { id: true, fullName: true, role: true } },
        messages: {
          include: {
            sender: { select: { id: true, fullName: true, role: true } },
          },
          orderBy: { createdAt: "asc" },
        },
      },
    });
  },
};
