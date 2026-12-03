/**
 * WHERE BIOMETRIC DEVICES SEND PUNCHES (ADR-0039). No user login: the device proves who it is.
 *
 *   POST /api/v1/attendance/device-api/punches     header X-Device-Key: "<device id>.<secret>"
 *        body { punches: [{ deviceUserId: "1042", punchedAt: "2026-12-03T09:02:11+05:30" }] }
 *        A device that was offline sends its backlog: duplicates are ignored.
 *
 *   ZKTeco / eSSL devices in "push" (ADMS / iclock) mode, registered with protocol ICLOCK, call
 *   these with their serial number (SN=...). They are outside /api/v1 because the devices always
 *   use these paths:
 *   GET  /iclock/cdata?SN=          the device asks for its settings
 *   POST /iclock/cdata?SN=&table=   ATTLOG lines with punches (other tables are acknowledged)
 *   GET  /iclock/getrequest?SN=     "any commands for me?": none
 *   POST /iclock/devicecmd?SN=      command results: acknowledged
 */
import {
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  Post,
  Query,
  VERSION_NEUTRAL,
} from '@nestjs/common';
import { ApiHeader, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { Public } from '../../common/decorators/access.decorators';
import { PunchBatchDto } from './dto/devices.dto';
import { PunchesService } from './punches.service';

/** A device may send up to 120 batches a minute. */
const DEVICE_LIMIT = { default: { ttl: 60_000, limit: 120 } };

@ApiTags('Attendance: device API')
@Controller({ version: VERSION_NEUTRAL })
export class DeviceApiController {
  constructor(private readonly punches: PunchesService) {}

  @Post('attendance/device-api/punches')
  @Public()
  @Throttle(DEVICE_LIMIT)
  @HttpCode(200)
  @ApiHeader({ name: 'X-Device-Key', required: true })
  async receive(@Headers('x-device-key') key: string | undefined, @Body() body: PunchBatchDto) {
    const device = await this.punches.deviceByKey(key);
    return this.punches.receive(
      device,
      body.punches.map((p) => ({ deviceUserId: p.deviceUserId, punchedAt: new Date(p.punchedAt) })),
    );
  }

  @Get('iclock/cdata')
  @Public()
  @Throttle(DEVICE_LIMIT)
  async iclockHello(@Query('SN') serialNo: string | undefined) {
    const device = await this.punches.deviceBySerial(serialNo);
    await this.punches.seen(device);
    return [
      `GET OPTION FROM: ${device.serialNo}`,
      'ATTLOGStamp=None',
      'OPERLOGStamp=9999',
      'ATTPHOTOStamp=None',
      'ErrorDelay=30',
      'Delay=10',
      'TransTimes=00:00;14:05',
      'TransInterval=1',
      'TransFlag=1111000000',
      'Realtime=1',
      'Encrypt=0',
    ].join('\n');
  }

  @Post('iclock/cdata')
  @Public()
  @Throttle(DEVICE_LIMIT)
  @HttpCode(200)
  async iclockUpload(
    @Query('SN') serialNo: string | undefined,
    @Query('table') table: string | undefined,
    @Body() body: unknown,
  ) {
    const device = await this.punches.deviceBySerial(serialNo);
    if (table !== 'ATTLOG') {
      await this.punches.seen(device);
      return 'OK';
    }
    const result = await this.punches.receiveIclock(device, typeof body === 'string' ? body : '');
    return `OK: ${result.received}`;
  }

  @Get('iclock/getrequest')
  @Public()
  @Throttle(DEVICE_LIMIT)
  async iclockCommands(@Query('SN') serialNo: string | undefined) {
    const device = await this.punches.deviceBySerial(serialNo);
    await this.punches.seen(device);
    return 'OK';
  }

  @Post('iclock/devicecmd')
  @Public()
  @Throttle(DEVICE_LIMIT)
  @HttpCode(200)
  async iclockCommandResult(@Query('SN') serialNo: string | undefined) {
    await this.punches.deviceBySerial(serialNo);
    return 'OK';
  }
}
